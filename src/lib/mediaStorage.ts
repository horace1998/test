import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { storage } from "../firebase";

function safeExt(file: File) {
  const raw = file.name.split(".").pop()?.toLowerCase() || "";
  if (!raw) return file.type.startsWith("video/") ? "mp4" : "jpg";
  return raw.replace(/[^a-z0-9]/g, "") || "bin";
}

export async function uploadUserMedia(params: {
  file: File;
  uid: string;
  domain: "oracle" | "goal-cover";
  linkedDirectiveId?: string;
}) {
  const { file, uid, domain, linkedDirectiveId } = params;
  const ext = safeExt(file);
  const fileName = `${Date.now()}-${crypto.randomUUID()}.${ext}`;
  const directiveSegment = linkedDirectiveId ? `${linkedDirectiveId}/` : "";
  const objectPath = `users/${uid}/${domain}/${directiveSegment}${fileName}`;
  const objectRef = ref(storage, objectPath);

  await uploadBytes(objectRef, file, {
    contentType: file.type || undefined,
    customMetadata: linkedDirectiveId ? { linkedDirectiveId } : undefined,
  });

  const downloadURL = await getDownloadURL(objectRef);
  return { downloadURL, objectPath };
}
