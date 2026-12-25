// src/order/order.service.ts
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { Order } from "./entities/order.entity";
import { OrderItem } from "src/order-item/entities/order-item.entity";
import { Product } from "src/product/entities/product.entity";
import { User } from "src/user/entities/user.entity";
import { CreateOrderDto } from "./dto/create-order.dto";
import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { OrderStatus } from "./dto/update-order.dto";
import { PaymentStatus } from "src/common/enums/payment-status.enum";
import { PaymentMethod } from "src/common/enums/payment-method.enum";
import { OrderType } from "src/common/enums/order-type.enum";
import { UserRole } from "src/common/enums/user-role.enum";
import { ApplicationStatus } from "src/common/enums/application-status.enum";
import { BusinessType } from "src/common/enums/business-type.enum";

@Injectable()
export class OrdersService {
  constructor(
    @InjectRepository(Order) private orderRepo: Repository<Order>,
    @InjectRepository(OrderItem) private itemRepo: Repository<OrderItem>,
    @InjectRepository(Product) private productRepo: Repository<Product>,
    @InjectRepository(User) private userRepo: Repository<User>
  ) {}

  async createOrder(dto: CreateOrderDto, userId: number) {
  const user = await this.userRepo.findOne({
    where: { id: userId },
    relations: ['sellerApplication'],
  });

  if (!user) {
    throw new NotFoundException('User not found');
  }

  const { items, address, shipping, tax, paymentMethod } = dto;

  if (!items?.length) {
    throw new BadRequestException('Order items are required');
  }

  // Determine order type
  let orderType: OrderType;

  if (user.role === UserRole.CUSTOMER) {
    orderType = OrderType.B2C;
  } else if (
    user.role === UserRole.SELLER &&
    user.sellerApplication?.status === ApplicationStatus.APPROVED &&
    (
      user.sellerApplication.businessType === BusinessType.WHOLESALER ||
      user.sellerApplication.businessType === BusinessType.RETAILER
    )
  ) {
    orderType = OrderType.B2B;
  } else {
    throw new ForbiddenException(
      'You are not allowed to place orders',
    );
  }

  // Combine duplicate product quantities
  const quantities = new Map<number, number>();

  for (const item of items) {
    if (
      !Number.isSafeInteger(item.productId) ||
      item.productId < 1 ||
      !Number.isSafeInteger(item.quantity) ||
      item.quantity < 1
    ) {
      throw new BadRequestException('Invalid product or quantity');
    }

    const quantity =
      (quantities.get(item.productId) ?? 0) + item.quantity;

    if (!Number.isSafeInteger(quantity)) {
      throw new BadRequestException('Invalid total quantity');
    }

    quantities.set(item.productId, quantity);
  }

  return this.orderRepo.manager.transaction(async (manager) => {
    let subtotalPaisa = 0;

    const orderItems: OrderItem[] = [];

    const sortedItems = [...quantities.entries()]
      .sort(([a], [b]) => a - b);

    for (const [productId, quantity] of sortedItems) {
      // Lock product to prevent simultaneous overselling
      const product = await manager
        .getRepository(Product)
        .createQueryBuilder('product')
        .innerJoinAndSelect('product.seller', 'seller')
        .innerJoinAndSelect('seller.sellerApplication', 'application')
        .where('product.id = :productId', { productId })
        .setLock('pessimistic_write', undefined, ['product'])
        .getOne();

      if (!product) {
        throw new NotFoundException(
          `Product ${productId} not found`,
        );
      }

      // Prevent self-purchasing
      if (product.seller.id === userId) {
        throw new BadRequestException(
          'You cannot purchase your own product',
        );
      }

      const sellerApplication = product.seller.sellerApplication;

      if (
        product.seller.role !== UserRole.SELLER ||
        !sellerApplication ||
        sellerApplication.status !== ApplicationStatus.APPROVED
      ) {
        throw new ForbiddenException(
          'Product seller is not approved',
        );
      }

      const sellerBusinessType = sellerApplication.businessType;

      let unitPrice = Number(product.price);

      // =========================
      // B2B VALIDATIONS
      // =========================
      if (orderType === OrderType.B2B) {
        const buyerBusinessType =
          user.sellerApplication.businessType;

        if (!product.isWholesaleAvailable) {
          throw new BadRequestException(
            `${product.name} is not available for wholesale`,
          );
        }

        // Wholesaler can only purchase from brand
        if (
          buyerBusinessType === BusinessType.WHOLESALER &&
          sellerBusinessType !== BusinessType.BRAND
        ) {
          throw new ForbiddenException(
            'Wholesalers can only purchase from brands',
          );
        }

        // Retailer can only purchase from wholesaler
        if (
          buyerBusinessType === BusinessType.RETAILER &&
          sellerBusinessType !== BusinessType.WHOLESALER
        ) {
          throw new ForbiddenException(
            'Retailers can only purchase from wholesalers',
          );
        }

        // Minimum order quantity validation
        if (
          !Number.isSafeInteger(product.minimumOrderQuantity) ||
          product.minimumOrderQuantity < 2 ||
          quantity < product.minimumOrderQuantity
        ) {
          throw new BadRequestException(
            `Minimum order quantity for ${product.name} is ${product.minimumOrderQuantity}`,
          );
        }

        // Apply wholesale price
        unitPrice = Number(product.wholesalePrice);

        if (
          product.wholesalePrice == null ||
          !Number.isFinite(unitPrice) ||
          unitPrice <= 0 ||
          unitPrice >= Number(product.price)
        ) {
          throw new BadRequestException(
            'Invalid wholesale price',
          );
        }
      }

      // =========================
      // B2C VALIDATIONS
      // =========================
      if (orderType === OrderType.B2C) {
        if (
          sellerBusinessType !== BusinessType.BRAND &&
          sellerBusinessType !== BusinessType.RETAILER
        ) {
          throw new ForbiddenException(
            'Customers cannot purchase from wholesalers',
          );
        }
      }

      // Price validation
      if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
        throw new BadRequestException('Invalid product price');
      }

      // Stock validation
      if (
        !Number.isSafeInteger(product.stock) ||
        product.stock < quantity
      ) {
        throw new BadRequestException(
          `Insufficient stock for ${product.name}`,
        );
      }

      // Calculate subtotal using database price
      subtotalPaisa += Math.round(unitPrice * 100) * quantity;

      if (!Number.isSafeInteger(subtotalPaisa)) {
        throw new BadRequestException('Order amount too large');
      }

      // Deduct stock
      product.stock -= quantity;

      await manager.update(Product, product.id, {
        stock: product.stock,
      });

      const orderItem = this.itemRepo.create({
        product,
        quantity,
      });

      orderItems.push(orderItem);
    }

    const shippingAmount = Number(shipping);
    const taxAmount = Number(tax);

    if (
      !Number.isFinite(shippingAmount) ||
      shippingAmount < 0 ||
      !Number.isFinite(taxAmount) ||
      taxAmount < 0
    ) {
      throw new BadRequestException('Invalid shipping or tax');
    }

    const subtotal = subtotalPaisa / 100;

    const total = (
      subtotalPaisa +
      Math.round(shippingAmount * 100) +
      Math.round(taxAmount * 100)
    ) / 100;

    // Create order
    const order = this.orderRepo.create({
      customer: user,
      orderType,
      street: address.street,
      city: address.city,
      state: address.state,
      postalCode: address.postalCode,
      country: address.country,
      subtotal,
      shipping: shippingAmount,
      tax: taxAmount,
      total,
      status: OrderStatus.PENDING,
      orderedAt: new Date(),
      paymentMethod: paymentMethod ?? PaymentMethod.COD,
      paymentStatus: PaymentStatus.PENDING,
    });

    const savedOrder = await manager.save(Order, order);

    for (const item of orderItems) {
      item.order = savedOrder;
    }

    await manager.save(OrderItem, orderItems);

    return manager.findOne(Order, {
      where: { id: savedOrder.id },
      relations: ['items', 'items.product', 'customer'],
    });
  });
}

  async updatePaymentStatus(
  orderId: number,
  paymentStatus: PaymentStatus,
) {
  const order = await this.orderRepo.findOne({
    where: { id: orderId },
  });

  if (!order) {
    throw new NotFoundException('Order not found');
  }

  if (order.paymentMethod !== PaymentMethod.COD) {
    throw new BadRequestException(
      'Payment status can only be updated for COD orders.',
    );
  }

  order.paymentStatus = paymentStatus;

  return this.orderRepo.save(order);
}

  async findOrdersBySeller(sellerId: number) {
  return this.orderRepo
    .createQueryBuilder('order')
    .leftJoinAndSelect('order.customer', 'customer')
    .leftJoinAndSelect('order.items', 'orderItem')

    .leftJoinAndSelect('orderItem.product', 'product')
    .where('product.sellerId = :sellerId', { sellerId })
    .getMany();
}


  async findAllForCustomer(userId: number) {
    return this.orderRepo.find({
      where: { customer: { id: userId } },
      relations: ['items', 'items.product'],
      order: { orderedAt: 'DESC' },
    });
  }

  async updateStatus(orderId: number, status: OrderStatus) {
    const order = await this.orderRepo.findOne({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Order not found');
    order.status = status;
    return this.orderRepo.save(order);
  }

  async findOne(id: number, userId: number) {
    const order = await this.orderRepo.findOne({
      where: { id, customer: { id: userId } },
      relations: ['items', 'items.product', 'customer'],
    });

    if (!order) {
      throw new NotFoundException(`Order with ID ${id} not found for this user.`);
    }
    return order;
  }

  // Admin-only method to find all orders
  async findAll(): Promise<Order[]> {
    return this.orderRepo.find({
      relations: ['items', 'items.product', 'customer'],
      order: { orderedAt: 'DESC' },
    });
  }
}
