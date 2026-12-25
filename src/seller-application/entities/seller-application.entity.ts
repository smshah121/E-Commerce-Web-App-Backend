/* eslint-disable prettier/prettier */
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
 
  OneToOne,
  JoinColumn,
} from 'typeorm';
import { User } from '../../user/entities/user.entity';
import { ApplicationStatus } from 'src/common/enums/application-status.enum';
import { BusinessType } from '../../common/enums/business-type.enum';

@Entity()
export class SellerApplication {
  @PrimaryGeneratedColumn()
  id!: number;

  @OneToOne(() => User, user => user.sellerApplication, {
  onDelete: 'CASCADE',
})
@JoinColumn()
user!: User;

  @Column({
    length: 100,
  })
  storeName!: string;

  @Column({
    type: 'text',
  })
  storeDescription!: string;

  @Column({
    length: 20,
  })
  phone!: string;

  @Column({
    type: 'text',
  })
  address!: string;

  @Column({
    type: 'enum',
    enum: ApplicationStatus,
    default: ApplicationStatus.PENDING,
  })
  status!: ApplicationStatus;

  @Column({
  type: 'enum',
  enum: BusinessType,
  default: BusinessType.RETAILER,
})
businessType!: BusinessType;

  @Column({
  type: 'text',
  nullable: true,
})
logo!: string | null;

@Column({
  type: 'text',
  nullable: true,
})
coverImage!: string | null;

  @CreateDateColumn()
  createdAt!: Date;


}