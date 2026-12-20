export async function readBookingFile(file: File): Promise<string> {
  if (file.size > 5_000_000) throw Error("File exceeds 5 MB.");
  if (file.type === "text/plain" || file.name.toLowerCase().endsWith(".txt"))
    return (await file.text()).slice(0, 10000);
  if (
    file.type !== "application/pdf" &&
    !file.name.toLowerCase().endsWith(".pdf")
  )
    throw Error("Choose a PDF or text file.");
  const pdf = await import("pdfjs-dist");
  const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
  pdf.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdf.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
  });
  try {
    const doc = await task.promise;
    let text = "";
    for (
      let i = 1;
      i <= Math.min(doc.numPages, 10) && text.length < 10000;
      i++
    ) {
      const content = await (await doc.getPage(i)).getTextContent();
      text +=
        content.items.map((item) => ("str" in item ? item.str : "")).join(" ") +
        "\n";
    }
    return text.slice(0, 10000);
  } finally {
    await task.destroy();
  }
}
