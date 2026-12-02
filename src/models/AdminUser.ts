import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn } from "typeorm";

@Entity("admin_users")
export class AdminUser {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ unique: true })
  email!: string;

  @Column({ type: "varchar", length: 120, nullable: true })
  name!: string | null;

  @Column()
  passwordHash!: string;

  @Column({ type: "enum", enum: ["admin", "editor"], default: "editor" })
  role!: "admin" | "editor";

  @Column({ nullable: true })
  lastLogin!: Date;

  // Empty while the account still uses a password given by someone else
  // (first account, reset from the command line): it must be replaced at the next sign-in.
  @Column({ type: "timestamp", nullable: true })
  passwordChangedAt!: Date | null;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
