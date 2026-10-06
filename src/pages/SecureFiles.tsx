import { useCallback, useEffect, useState, type FormEvent } from "react";
import { open, save } from "@tauri-apps/plugin-dialog";
import {
  addVaultFile,
  createVault,
  deleteVaultItem,
  exportVaultItem,
  getVaultStatus,
  listVaultItems,
  lockVault,
  unlockVault,
  verifyVaultItem,
  type VaultItem,
  type VaultListing,
  type VaultStatus,
} from "../services/toolsApi";
import { errorMessage } from "../utils/errors";
import { formatBytes } from "../utils/format";

const MIN_LENGTH = 8;

function PassphraseForm({
  creating,
  busy,
  onSubmit,
}: {
  creating: boolean;
  busy: boolean;
  onSubmit: (passphrase: string) => Promise<void>;
}) {
  const [passphrase, setPassphrase] = useState("");
  const [confirm, setConfirm] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (creating && passphrase.length < MIN_LENGTH) {
      setProblem(`Use at least ${MIN_LENGTH} characters.`);
      return;
    }
    if (creating && passphrase !== confirm) {
      setProblem("The two passphrases do not match.");
      return;
    }
    setProblem(null);
    await onSubmit(passphrase);
    setPassphrase("");
    setConfirm("");
  }

  return (
    <form className="vault-form" onSubmit={submit}>
      <h2>{creating ? "Create your vault" : "Unlock the vault"}</h2>
      <p className="pm-note">
        {creating
          ? "Choose a passphrase. Your files are encrypted with a key made from it. There is no way to recover the passphrase, and no way to open the vault without it."
          : "Enter your passphrase to see and open your files."}
      </p>
      <label htmlFor="vault-pass">Passphrase</label>
      <input
        id="vault-pass"
        className="search"
        type="password"
        value={passphrase}
        onChange={(e) => setPassphrase(e.target.value)}
        autoComplete="off"
        autoFocus
      />
      {creating && (
        <>
          <label htmlFor="vault-confirm">Repeat the passphrase</label>
          <input
            id="vault-confirm"
            className="search"
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            autoComplete="off"
          />
        </>
      )}
      {problem && (
        <p className="scan-error" role="alert">
          {problem}
        </p>
      )}
      <div>
        <button type="submit" className="btn btn-primary" disabled={busy || passphrase === ""}>
          {busy ? "Working" : creating ? "Create vault" : "Unlock"}
        </button>
      </div>
    </form>
  );
}

function ItemRow({
  item,
  busy,
  onVerify,
  onRestore,
  onDelete,
}: {
  item: VaultItem;
  busy: boolean;
  onVerify: () => void;
  onRestore: () => void;
  onDelete: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  return (
    <tr>
      <td className="cell-name">{item.name}</td>
      <td className="is-numeric">{formatBytes(item.size)}</td>
      <td>{new Date(item.addedMs).toLocaleString()}</td>
      <td className="mono" title={item.sha256}>
        {item.sha256.slice(0, 12)}
      </td>
      <td className="vault-actions">
        <button type="button" className="text-link" disabled={busy} onClick={onVerify}>
          Verify
        </button>
        <button type="button" className="text-link" disabled={busy} onClick={onRestore}>
          Restore
        </button>
        {confirming ? (
          <>
            <button
              type="button"
              className="text-link vault-danger"
              disabled={busy}
              onClick={() => {
                setConfirming(false);
                onDelete();
              }}
            >
              Delete for good
            </button>
            <button type="button" className="text-link" onClick={() => setConfirming(false)}>
              Cancel
            </button>
          </>
        ) : (
          <button type="button" className="text-link" disabled={busy} onClick={() => setConfirming(true)}>
            Delete
          </button>
        )}
      </td>
    </tr>
  );
}

export function SecureFiles() {
  const [status, setStatus] = useState<VaultStatus | null>(null);
  const [listing, setListing] = useState<VaultListing>({ items: [], damaged: 0 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [removeOriginal, setRemoveOriginal] = useState(false);

  const loadItems = useCallback(async () => {
    setListing(await listVaultItems());
  }, []);

  // Load the vault state once. The vault locks again when this page closes,
  // so the key is only in memory while the page is open.
  useEffect(() => {
    let cancelled = false;
    getVaultStatus()
      .then(async (s) => {
        if (cancelled) return;
        setStatus(s);
        if (s.unlocked) await loadItems();
      })
      .catch((err) => !cancelled && setError(errorMessage(err)));
    return () => {
      cancelled = true;
      lockVault().catch(() => {});
    };
  }, [loadItems]);

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await work();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const submitPassphrase = (passphrase: string) =>
    run(async () => {
      const next = status?.initialized ? await unlockVault(passphrase) : await createVault(passphrase);
      setStatus(next);
      await loadItems();
    });

  const lockNow = () =>
    run(async () => {
      setStatus(await lockVault());
      setListing({ items: [], damaged: 0 });
    });

  const addFile = () =>
    run(async () => {
      const picked = await open({ multiple: false, directory: false, title: "Choose a file to protect" });
      if (typeof picked !== "string") return;
      const item = await addVaultFile(picked, removeOriginal);
      await loadItems();
      setStatus(await getVaultStatus());
      setNotice(`${item.name} is now encrypted in the vault${removeOriginal ? ", and the original was removed" : ""}.`);
    });

  const verify = (item: VaultItem) =>
    run(async () => {
      await verifyVaultItem(item.id);
      setNotice(`${item.name} is intact. It decrypts and matches its saved fingerprint.`);
    });

  const restore = (item: VaultItem) =>
    run(async () => {
      const destination = await save({ title: "Restore file to", defaultPath: item.name });
      if (typeof destination !== "string") return;
      await exportVaultItem(item.id, destination);
      setNotice(`${item.name} was restored. The vault still holds its encrypted copy.`);
    });

  const remove = (item: VaultItem) =>
    run(async () => {
      await deleteVaultItem(item.id);
      await loadItems();
      setStatus(await getVaultStatus());
      setNotice(`${item.name} was deleted from the vault.`);
    });

  if (!status) {
    return error ? (
      <p className="scan-error" role="alert">
        {error}
      </p>
    ) : (
      <p className="page-loading">Loading</p>
    );
  }

  return (
    <div className="vault">
      {error && (
        <p className="scan-error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="ev-notice" role="status">
          {notice}
        </p>
      )}

      {!status.unlocked ? (
        <PassphraseForm creating={!status.initialized} busy={busy} onSubmit={submitPassphrase} />
      ) : (
        <>
          <div className="vault-toolbar">
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void addFile()}>
              Add a file
            </button>
            <label className="vault-check">
              <input type="checkbox" checked={removeOriginal} onChange={(e) => setRemoveOriginal(e.target.checked)} />
              Delete the original after it is stored
            </label>
            <span className="toolbar-end">
              <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => void lockNow()}>
                Lock vault
              </button>
            </span>
          </div>

          {listing.items.length === 0 ? (
            <p className="pm-empty">
              The vault is empty. Add a file to encrypt it. Files up to 256 MB are supported, one at a time.
            </p>
          ) : (
            <div className="pm-scroll">
              <table className="pm-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th className="is-numeric">Size</th>
                    <th>Added</th>
                    <th>Fingerprint</th>
                    <th>
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {listing.items.map((item) => (
                    <ItemRow
                      key={item.id}
                      item={item}
                      busy={busy}
                      onVerify={() => void verify(item)}
                      onRestore={() => void restore(item)}
                      onDelete={() => void remove(item)}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {listing.damaged > 0 && (
            <p className="scan-error" role="alert">
              {listing.damaged} {listing.damaged === 1 ? "item" : "items"} could not be read. Their details were
              changed or damaged.
            </p>
          )}
        </>
      )}

      <p className="pm-note">
        Files are encrypted with XChaCha20-Poly1305. The key comes from your passphrase through Argon2id and is kept
        in memory only while the vault is open. The vault locks when you leave this page or close the app. It protects
        files stored on this computer; it cannot protect a file while it is open or restored, and deleting an
        original does not securely erase it from the disk.
      </p>
    </div>
  );
}
