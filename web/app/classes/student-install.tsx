import { EXTENSION_ZIP_PATH } from "@/lib/extension-install";
import { PRODUCT_NAME } from "@/lib/brand";

export function StudentInstall({ joinCode }: { joinCode: string }) {
  return (
    <section className="create-card install-card">
      <h2 className="card-title">Students</h2>
      <p className="muted">
        Send them this zip and the join code. They load it unpacked in Chrome — there is no
        student website.
      </p>
      <ol className="install-steps">
        <li>
          Download <span className="mono">{PRODUCT_NAME}.zip</span> and unzip it. Load the
          unzipped <span className="mono">certisafe</span> folder.
        </li>
        <li>
          Chrome → <span className="mono">chrome://extensions</span> → Developer mode →{" "}
          <strong>Load unpacked</strong> → select that folder (not the zip).
        </li>
        <li>
          Open the {PRODUCT_NAME} icon, sign in as a student (not a professor account), then
          paste this class code.
        </li>
      </ol>
      <div className="install-actions">
        <a className="btn btn-primary" href={EXTENSION_ZIP_PATH} download>
          Download {PRODUCT_NAME}.zip
        </a>
        <p className="install-code">
          Join code <span className="mono">{joinCode}</span>
        </p>
      </div>
    </section>
  );
}
