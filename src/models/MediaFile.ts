import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from "typeorm";

export type MediaKind = "image" | "audio";

// Uploaded files are kept in Postgres so they survive redeploys on hosts
// with an ephemeral disk (Render free plan). The binary columns are never
// selected by default; they are streamed by routes/media.ts.
@Entity("media_files")
export class MediaFile {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "varchar", length: 10 })
  kind!: MediaKind;

  @Column({ type: "varchar", length: 100 })
  mimeType!: string;

  @Column({ type: "varchar", length: 255 })
  originalName!: string;

  @Column({ type: "int" })
  size!: number;

  @Column({ type: "int", nullable: true })
  width!: number | null;

  @Column({ type: "int", nullable: true })
  height!: number | null;

  @Column({ type: "bytea", select: false })
  data!: Buffer;

  @Column({ type: "bytea", nullable: true, select: false })
  thumbnail!: Buffer | null;

  @CreateDateColumn()
  createdAt!: Date;
}
