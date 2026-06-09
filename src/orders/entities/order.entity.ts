import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { ShipmentStatus } from '../../common/enums/shipment-status.enum';
import { TrackingHistoryEntity } from './tracking-history.entity';

@Entity('orders')
export class OrderEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index({ unique: true })
  @Column({ name: 'order_id' })
  orderId!: string;

  @Column({ name: 'courier_partner' })
  courierPartner!: string;

  @Column({ name: 'courier_order_id', nullable: true, type: 'varchar' })
  courierOrderId!: string | null;

  @Column({ name: 'awb_number', nullable: true, type: 'varchar' })
  awbNumber!: string | null;

  @Column({
    type: 'enum',
    enum: ShipmentStatus,
    default: ShipmentStatus.CREATED,
  })
  status!: ShipmentStatus;

  @Column({ name: 'request_payload', type: 'jsonb', nullable: true })
  requestPayload!: Record<string, unknown> | null;

  @Column({ name: 'response_payload', type: 'jsonb', nullable: true })
  responsePayload!: Record<string, unknown> | null;

  @Column({ name: 'last_error', type: 'jsonb', nullable: true })
  lastError!: Record<string, unknown> | null;

  @Column({ name: 'batch_id', nullable: true, type: 'uuid' })
  batchId!: string | null;

  @OneToMany(() => TrackingHistoryEntity, (history) => history.order)
  trackingHistory!: TrackingHistoryEntity[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
