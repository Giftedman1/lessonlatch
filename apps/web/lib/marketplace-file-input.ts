import { createHash } from "node:crypto";

export function validateMarketUpload(
  filename: string,
  mime: string,
  data: Buffer,
  cover: boolean,
) {
  if (
    data.length < 1 ||
    data.length > 512000 ||
    !/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,95}$/.test(filename)
  )
    return null;
  if (cover) {
    if (
      mime !== "image/png" ||
      !/\.png$/i.test(filename) ||
      data.length < 45 ||
      data.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a" ||
      data.readUInt32BE(8) !== 13 ||
      data.toString("ascii", 12, 16) !== "IHDR" ||
      data.subarray(-12).toString("hex") !== "0000000049454e44ae426082"
    )
      return null;
    const width = data.readUInt32BE(16),
      height = data.readUInt32BE(20);
    if (width < 1 || height < 1 || width > 2400 || height > 2400) return null;
  } else {
    if (!["text/plain", ""].includes(mime) || !/\.txt$/i.test(filename))
      return null;
    try {
      const content = new TextDecoder("utf-8", { fatal: true }).decode(data);
      if (
        [...content].some(
          (char) =>
            char.charCodeAt(0) < 32 && !["\t", "\r", "\n"].includes(char),
        )
      )
        return null;
    } catch {
      return null;
    }
  }
  return {
    mime: cover ? "image/png" : "text/plain",
    extension: cover ? "png" : "txt",
    sha256: createHash("sha256").update(data).digest("hex"),
  };
}
