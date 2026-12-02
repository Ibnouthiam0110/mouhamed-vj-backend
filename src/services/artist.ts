import { AppDataSource } from "../data-source";
import { Artist } from "../models/Artist";

export const ARTIST_NAME = "Mouhamed VJ";

// The site belongs to a single artist. The record is created on first use.
export const getOrCreateArtist = async (): Promise<Artist> => {
  const repository = AppDataSource.getRepository(Artist);
  const existing = await repository.findOne({ where: { name: ARTIST_NAME } });
  if (existing) return existing;

  return repository.save(
    repository.create({
      name: ARTIST_NAME,
      bio: "",
      profileImage: "",
      socialLinks: { facebook: "", instagram: "", youtube: "", spotify: "" },
      stats: { streams: 0, followers: 0 },
    })
  );
};
