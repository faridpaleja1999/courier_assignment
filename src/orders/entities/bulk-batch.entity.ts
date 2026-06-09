import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { BatchStatus } from '../../common/enums/batch-status.enum';

@Entity('bulk_batches')
export class BulkBatchEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({
    type: 'enum',
    enum: BatchStatus,
    default: BatchStatus.PENDING,
  })
  status!: BatchStatus;

  @Column({ name: 'total_count', default: 0 })
  totalCount!: number;

  @Column({ name: 'success_count', default: 0 })
  successCount!: number;

  @Column({ name: 'failure_count', default: 0 })
  failureCount!: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
