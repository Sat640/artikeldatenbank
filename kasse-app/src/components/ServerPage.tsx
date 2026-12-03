import { useApp } from "../lib/app";
import { PageHeader } from "../ui/ui";
import ServerView from "./ServerView";

export default function ServerPage() {
  const app = useApp();
  return (
    <div className="h-full overflow-y-auto p-6">
      <PageHeader title="Server" subtitle="Verbindung zur Artikeldatenbank und Synchronisierung der Artikel" />
      <ServerView settings={app.settings} syncing={app.syncing} syncStatus={app.syncStatus} articleCount={app.articleCount} onSave={app.save} onSync={app.sync} />
    </div>
  );
}
