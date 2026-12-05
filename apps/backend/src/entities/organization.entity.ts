import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity({ name: 'organizations' })
export class Organization {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  name: string;

  @Column({ unique: true })
  slug: string;

  @Column({ default: 'America/Mexico_City' })
  timezone: string;

  @Column({ default: 'MXN' })
  currency: string;

  /** Giro: tacos, neveria, perfumeria, cafeteria, tienda, otro… (texto libre). */
  @Column({ name: 'business_type', type: 'text', nullable: true })
  businessType: string | null;

  /** Panel sencillo: solo Hoy, Caja, Ventas, Productos y Ajustes. */
  @Column({ name: 'simple_mode', type: 'boolean', default: true })
  simpleMode: boolean;

  /** La caja pide un nombre para cada cuenta (ej. «Abraham»); se guarda en orders.table_label. */
  @Column({ name: 'ask_check_name', type: 'boolean', default: false })
  askCheckName: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
