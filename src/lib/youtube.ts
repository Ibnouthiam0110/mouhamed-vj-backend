const ID_RE = /^[A-Za-z0-9_-]{11}$/;
const HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
  "youtu.be",
]);

export const extractYoutubeId = (input: string): string | null => {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (!["http:", "https:"].includes(url.protocol) || !HOSTS.has(url.hostname.toLowerCase())) {
    return null;
  }

  let id: string | null = null;
  if (url.hostname.toLowerCase() === "youtu.be") {
    id = url.pathname.split("/")[1] || null;
  } else if (url.searchParams.get("v")) {
    id = url.searchParams.get("v");
  } else {
    const [, kind, value] = url.pathname.split("/");
    if (["embed", "shorts", "live", "v"].includes(kind)) id = value || null;
  }

  return id && ID_RE.test(id) ? id : null;
};

// The public site reads the video id from "watch?v=", so every link is stored in that form.
export const normalizeYoutubeUrl = (input: string): string | null => {
  const id = extractYoutubeId(input);
  return id ? `https://www.youtube.com/watch?v=${id}` : null;
};
