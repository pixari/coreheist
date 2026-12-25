/** Saves a small text file on the person's device. */
export function downloadText(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  // The browser has taken the file by the next task; some need a moment more.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
