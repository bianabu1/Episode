// In-memory work queue with bounded redelivery and dead-lettering (EP-0407). A durable
// queue must keep the same contract: a message leaves the queue only by ack or dead-letter.

export interface QueueMessage<T> {
  id: string;
  payload: T;
  receiveCount: number;
}

export interface DeadLetter<T> {
  message: QueueMessage<T>;
  reason: string;
}

export interface WorkQueue<T> {
  enqueue(id: string, payload: T): void;
  receive(): QueueMessage<T> | undefined;
  ack(id: string): void;
  nack(id: string, reason: string): 'requeued' | 'dead_lettered';
  deadLetters(): readonly DeadLetter<T>[];
}

export function createInMemoryQueue<T>(options: {
  maxReceives: number;
  onDeadLetter?: (letter: DeadLetter<T>) => void;
}): WorkQueue<T> {
  if (!Number.isSafeInteger(options.maxReceives) || options.maxReceives < 1) {
    throw new RangeError('maxReceives must be a positive integer');
  }
  const ready: QueueMessage<T>[] = [];
  const inFlight = new Map<string, QueueMessage<T>>();
  const dead: DeadLetter<T>[] = [];
  const knownIds = new Set<string>();

  return {
    enqueue(id, payload) {
      if (knownIds.has(id)) throw new Error(`duplicate message id ${id}`);
      knownIds.add(id);
      ready.push({ id, payload, receiveCount: 0 });
    },
    receive() {
      const message = ready.shift();
      if (!message) return undefined;
      message.receiveCount += 1;
      inFlight.set(message.id, message);
      return message;
    },
    ack(id) {
      inFlight.delete(id);
    },
    nack(id, reason) {
      const message = inFlight.get(id);
      if (!message) throw new Error(`message ${id} is not in flight`);
      inFlight.delete(id);
      if (message.receiveCount < options.maxReceives) {
        ready.push(message);
        return 'requeued';
      }
      const letter: DeadLetter<T> = { message, reason };
      dead.push(letter);
      try {
        options.onDeadLetter?.(letter);
      } catch {
        // The letter is already recorded; a failing alert sink must not stop the drain.
      }
      return 'dead_lettered';
    },
    deadLetters() {
      return dead;
    },
  };
}

// Runs the handler on every ready message until the queue is empty. A thrown error nacks
// the message; only the error name is recorded so messages cannot leak into alerts.
export async function drainQueue<T>(
  queue: WorkQueue<T>,
  handler: (message: QueueMessage<T>) => Promise<void>,
): Promise<number> {
  let processed = 0;
  for (let message = queue.receive(); message; message = queue.receive()) {
    try {
      await handler(message);
      queue.ack(message.id);
    } catch (error) {
      const name = error instanceof Error ? error.name : 'UnknownError';
      queue.nack(message.id, `handler_error:${name}`);
    }
    processed += 1;
  }
  return processed;
}
