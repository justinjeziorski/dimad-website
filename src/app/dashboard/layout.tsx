import AccessGuard from "@/components/membership/AccessGuard";
import WorkspaceSideNav from "@/components/dashboard/WorkspaceSideNav";

const EMBED_GUARD = `try{if(window.parent!==window)document.documentElement.dataset.workspaceEmbed="1"}catch(e){}`;

const FRAME_CSS = `
  html[data-workspace-embed="1"] .dimad-workspace-nav { display: none !important; }
  html[data-workspace-embed="1"] .dimad-workspace-frame { display: block !important; }
`;

export default function DashboardRoutesLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: EMBED_GUARD }} />
      <style dangerouslySetInnerHTML={{ __html: FRAME_CSS }} />
      <div
        className="dimad-workspace-frame"
        style={{ display: "flex", alignItems: "flex-start", minHeight: "100vh", width: "100%" }}
      >
        <WorkspaceSideNav />
        <div style={{ flex: "1 1 auto", minWidth: 0, width: "100%" }}>
          <AccessGuard>{children}</AccessGuard>
        </div>
      </div>
    </>
  );
}
