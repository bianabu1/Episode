import { Card } from '../components/ui/Card';
import { type PublishingView } from './publishing-view';

export function PublishingPanel({ view }: { view: PublishingView }) {
  return (
    <section aria-labelledby="publishing-heading">
      <h1 id="publishing-heading">Publishing Center</h1>
      <div className="ep-publishing-columns">
        {view.columns.map((column) => (
          <Card key={column.state}>
            <h2>
              {column.label} ({column.posts.length})
            </h2>
            <ul>
              {column.posts.map((post) => (
                <li key={post.id}>
                  <strong>{post.title}</strong> · {post.channel}
                  {post.when && <> · {post.when}</>}
                  {post.reason && <p role="note">Blocked: {post.reason}</p>}
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </section>
  );
}
