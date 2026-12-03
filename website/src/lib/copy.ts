/**
 * "Copy" buttons for code blocks and checksums. A button copies its
 * `data-copy` value, or the code in the block it sits in. Delegated, so
 * buttons added later (for example a release's checksums) work too.
 */
export function enableCopyButtons() {
  document.addEventListener("click", async (e) => {
    const button = (e.target as HTMLElement).closest<HTMLButtonElement>(".code-copy");
    if (!button) return;
    const text = button.dataset.copy ?? button.closest(".code-block")?.querySelector("code")?.textContent ?? "";
    try {
      await navigator.clipboard.writeText(text.trim());
      flash(button, "Copied");
    } catch {
      flash(button, "Press Ctrl+C");
    }
  });
}

function flash(button: HTMLButtonElement, label: string) {
  const original = button.dataset.label ?? button.textContent ?? "Copy";
  button.dataset.label = original;
  button.textContent = label;
  button.classList.add("is-done");
  window.setTimeout(() => {
    button.textContent = original;
    button.classList.remove("is-done");
  }, 1600);
}
