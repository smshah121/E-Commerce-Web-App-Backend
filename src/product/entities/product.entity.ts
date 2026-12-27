import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, OneToMany } from 'typeorm';
import { User } from 'src/user/entities/user.entity';
import { ProductImage } from 'src/product-image/entities/product-image.entity';
import { OrderItem } from 'src/order-item/entities/order-item.entity';
import { ProductCategory } from 'src/common/enums/product-category.enum';

@Entity()
export class Product {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  name!: string;

  @Column()
  description!: string;

  @Column({
  type: 'numeric',
  precision: 10,
  scale: 2,
})
price!: number;


@Column({ default: false })
isWholesaleAvailable!: boolean;

@Column({
  type: 'decimal',
  precision: 10,
  scale: 2,
  nullable: true,
})
wholesalePrice!: number;



@Column({ type: 'int', default: 10 })
minimumOrderQuantity!: number;



  @Column({ nullable: true })
  stock!: number;

  @Column({
  type: 'enum',
  enum: ProductCategory,
  default: ProductCategory.OTHER,
})
category!: ProductCategory;

  @ManyToOne(() => User, user => user.products, { onDelete: 'SET NULL', eager: true })
  seller!: User;

  @OneToMany(() => ProductImage, image => image.product, { cascade: true , eager: true })
  images!: ProductImage[];

  @OneToMany(() => OrderItem, item => item.product)
  orderItems!: OrderItem[];
}
