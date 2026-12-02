import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, CreateDateColumn, Index } from "typeorm";
import { AdminUser } from "./AdminUser";

// Server-side admin sessions. Only a SHA-256 hash of the cookie token is stored,
// so a database leak does not give access to open sessions.
@Entity("admin_sessions")
export class AdminSession {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Index({ unique: true })
  @Column({ type: "varchar", length: 64 })
  tokenHash!: string;

  @ManyToOne(() => AdminUser, { onDelete: "CASCADE" })
  user!: AdminUser;

  @Column()
  userId!: string;

  @Column({ type: "varchar", length: 300, nullable: true })
  userAgent!: string | null;

  @Column({ type: "varchar", length: 64, nullable: true })
  ip!: string | null;

  @Column({ type: "boolean", default: false })
  persistent!: boolean;

  @Column({ type: "timestamp" })
  expiresAt!: Date;

  @Column({ type: "timestamp" })
  lastSeenAt!: Date;

  @CreateDateColumn()
  createdAt!: Date;
}
