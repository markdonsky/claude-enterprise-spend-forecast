/**
 * Saves a file. Inside Claude, the person confirms first. Resolves to a message if it didn't work.
 */
export async function saveFile(filename, blob) {
  if (window.claude?.use) {
    const downloads = await window.claude.use('downloads');
    if (!downloads) return 'You can’t save files here. Open this page in Claude on a computer.';
    try {
      await downloads.save({ filename, data: blob });
      return null;
    } catch (error) {
      return error.code === 'declined' ? null : 'Couldn’t save the file. Try again.';
    }
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  return null;
}
