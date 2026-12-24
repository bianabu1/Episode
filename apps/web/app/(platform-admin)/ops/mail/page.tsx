import { MailCenterPanel } from '../../../../src/mail-center/MailCenterPanel';
import { buildMailCenterView } from '../../../../src/mail-center/mail-center-view';

export default function MailPage() {
  return <MailCenterPanel rows={buildMailCenterView()} />;
}
