import { Brand } from "@/app/components/brand";
import { HandOffToExtension } from "./hand-off";

export default function ExtensionAuthDonePage() {
  return (
    <div className="auth">
      <div className="auth-shell">
        <Brand />
        <h1>Almost done</h1>
        <HandOffToExtension />
      </div>
    </div>
  );
}
