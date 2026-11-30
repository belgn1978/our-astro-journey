document.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-copy-target]");
  if (!button) return;
  const code = document.getElementById(button.dataset.copyTarget);
  const status = button.parentElement?.nextElementSibling;
  if (!code) return;
  try {
    await navigator.clipboard.writeText(code.textContent.trim());
    button.textContent = "Copied";
    if (status) status.textContent = "Discount code copied to clipboard.";
  } catch {
    if (status) status.textContent = "Copy was blocked by your browser. Select and copy the code shown.";
  }
});
