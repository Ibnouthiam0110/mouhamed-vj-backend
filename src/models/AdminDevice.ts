import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, CreateDateColumn, Index } from "typeorm";
import { AdminUser } from "./AdminUser";

// Browsers that already signed in successfully. Repeated wrong passwords lock the
// account for unknown browsers only, so nobody can lock the artist out of his own devices.
@Entity("admin_devices")
export class AdminDevice {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Index({ unique: true })
  @Column({ type: "varchar", length: 64 })
  tokenHash!: string;

  @ManyToOne(() => AdminUser, { onDelete: "CASCADE" })
  user!: AdminUser;

  @Column()
  userId!: string;

  @Column({ type: "int", default: 0 })
  failedLoginAttempts!: number;

  @Column({ type: "timestamp" })
  lastUsedAt!: Date;

  @CreateDateColumn()
  createdAt!: Date;
}
