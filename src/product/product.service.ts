import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { CreateProductDto } from "./dto/create-product.dto";
import { InjectRepository } from "@nestjs/typeorm";
import { Product } from "./entities/product.entity";
import { ProductImage } from "src/product-image/entities/product-image.entity";
import { User } from "src/user/entities/user.entity";
import { In, Repository } from "typeorm";
import { CreateProductImageDto } from "src/product-image/dto/create-product-image.dto";
import { UpdateProductDto } from "./dto/update-product.dto";
import cloudinary from 'src/common/cloudinary/cloudinary.config';


import * as streamifier from 'streamifier';
import { UserRole } from "src/common/enums/user-role.enum";
import { ApplicationStatus } from "src/common/enums/application-status.enum";
import { BusinessType } from "src/common/enums/business-type.enum";



@Injectable()
export class ProductsService {
  constructor(
    @InjectRepository(Product) private productRepo: Repository<Product>,
    @InjectRepository(ProductImage) private imageRepo: Repository<ProductImage>,
    @InjectRepository(User) private userRepo: Repository<User>
  ) {}

  private validateWholesaleProduct(product: Product): void {
  if (typeof product.isWholesaleAvailable !== 'boolean') {
    throw new BadRequestException(
      'Wholesale availability must be a boolean.',
    );
  }
  // If wholesale is disabled, wholesale price is not required
  if (!product.isWholesaleAvailable) {
    return;
  }
  if (
    !Number.isInteger(product.minimumOrderQuantity) ||
    product.minimumOrderQuantity < 2
  ) {
    throw new BadRequestException(
      'Minimum wholesale order quantity must be at least 2.',
    );
  }



  const wholesalePrice = Number(product.wholesalePrice);
  const retailPrice = Number(product.price);

  // Wholesale price validation
  if (
    product.wholesalePrice == null ||
    !Number.isFinite(wholesalePrice) ||
    wholesalePrice <= 0
  ) {
    throw new BadRequestException(
      'A valid wholesale price is required.',
    );
  }

  // Wholesale price must be less than retail price
  if (
    !Number.isFinite(retailPrice) ||
    wholesalePrice >= retailPrice
  ) {
    throw new BadRequestException(
      'Wholesale price must be less than retail price.',
    );
  }
}

 async createProduct(
  dto: CreateProductDto,
  sellerId: number,
) {
  const seller = await this.userRepo.findOne({
    where: { id: sellerId },
    relations: ['sellerApplication'],
  });

  if (!seller) {
    throw new NotFoundException('Seller not found');
  }

  if (
    seller.role !== UserRole.SELLER ||
    !seller.sellerApplication ||
    seller.sellerApplication.status !== ApplicationStatus.APPROVED
  ) {
    throw new ForbiddenException(
      'Only approved sellers can create products.',
    );
  }

  const businessType = seller.sellerApplication.businessType;

  // Only brands and wholesalers can sell wholesale products
  if (
    dto.isWholesaleAvailable &&
    businessType !== BusinessType.BRAND &&
    businessType !== BusinessType.WHOLESALER
  ) {
    throw new ForbiddenException(
      'Only brands and wholesalers can sell wholesale products.',
    );
  }

  const product = this.productRepo.create({
    ...dto,
    seller,
    isWholesaleAvailable: dto.isWholesaleAvailable ?? false,
    minimumOrderQuantity: dto.minimumOrderQuantity ?? 50,
  });

  this.validateWholesaleProduct(product);

  return this.productRepo.save(product);
}

  async addImage(productId: number, file: Express.Multer.File) {
  const product = await this.productRepo.findOneBy({ id: productId });
  if (!product) throw new NotFoundException('Product not found');

  return new Promise(async (resolve, reject) => {
    try {
      const uploadStream = cloudinary.uploader.upload_stream(
        { folder: 'products' },
        async (error, result) => {
          if (error) return reject(error);
          if (!result?.secure_url) return reject(new Error('Cloudinary upload failed'));

          const image = this.imageRepo.create({
            image: result.secure_url,
            product,
          });
          const savedImage = await this.imageRepo.save(image);
          resolve(savedImage);
        }
      );

      // Convert buffer to readable stream and pipe to Cloudinary
      streamifier.createReadStream(file.buffer).pipe(uploadStream);
    } catch (err) {
      reject(err);
    }
  });
}

async updateProduct(
  id: number,
  dto: UpdateProductDto,
  sellerId: number,
) {
  if (!Number.isSafeInteger(sellerId) || sellerId < 1) {
    throw new ForbiddenException('Invalid seller ID');
  }

  const product = await this.productRepo.findOne({
    where: {
      id,
      seller: { id: sellerId },
    },
    relations: ['seller', 'seller.sellerApplication'],
  });

  if (!product) {
    throw new NotFoundException('Product not found');
  }

  const application = product.seller.sellerApplication;

  if (
    product.seller.role !== UserRole.SELLER ||
    !application ||
    application.status !== ApplicationStatus.APPROVED
  ) {
    throw new ForbiddenException(
      'Only approved sellers can update products.',
    );
  }

  Object.assign(product, dto);

  // Only brands and wholesalers can enable wholesale
  if (
    product.isWholesaleAvailable &&
    application.businessType !== BusinessType.BRAND &&
    application.businessType !== BusinessType.WHOLESALER
  ) {
    throw new ForbiddenException(
      'Only brands and wholesalers can sell wholesale products.',
    );
  }

  this.validateWholesaleProduct(product);

  const savedProduct = await this.productRepo.save(product);

  return {
    ...savedProduct,
    seller: {
      id: product.seller.id,
      name: product.seller.name,
    },
  };
}
  async deleteProduct(id: number) {
    const product = await this.productRepo.findOneBy({ id });
    if (!product) throw new NotFoundException('Product not found');

    return this.productRepo.remove(product);
  }

  async deleteImage(imageId: number) {
    const image = await this.imageRepo.findOneBy({ id: imageId });
    if (!image) throw new NotFoundException('Image not found');

    return this.imageRepo.remove(image);
  }

  async findAll() {
  const products = await this.productRepo.find({
    where: {
      seller: {
        role: UserRole.SELLER,
        sellerApplication: {
          status: ApplicationStatus.APPROVED,
          businessType: In([
            BusinessType.BRAND,
            BusinessType.RETAILER,
          ]),
        },
      },
    },
    relations: [
      'images',
      'seller',
      'seller.sellerApplication',
    ],
  });

  return products.map((product) => {
    const {
      wholesalePrice,
      minimumOrderQuantity,
      isWholesaleAvailable,
      seller,
      ...retailProduct
    } = product;

    return {
      ...retailProduct,
      seller: {
        id: seller.id,
        name: seller.name,
        sellerApplication: seller.sellerApplication,
      },
    };
  });
}

  async findOne(id: number) {
  const product = await this.productRepo.findOne({
    where: {
      id,
      seller: {
        role: UserRole.SELLER,
        sellerApplication: {
          status: ApplicationStatus.APPROVED,
          businessType: In([
            BusinessType.BRAND,
            BusinessType.RETAILER,
          ]),
        },
      },
    },
    relations: [
      'images',
      'seller',
      'seller.sellerApplication',
    ],
  });

  if (!product) {
    throw new NotFoundException('Product not found');
  }

  const {
    wholesalePrice,
    minimumOrderQuantity,
    isWholesaleAvailable,
    seller,
    ...retailProduct
  } = product;

  return {
    ...retailProduct,
    seller: {
      id: seller.id,
      name: seller.name,
      sellerApplication: seller.sellerApplication,
    },
  };
}
  async findBySeller(sellerId: number) {
  console.log('Fetching products for seller ID:', sellerId);
  const products = await this.productRepo.find({
    where: { seller: { id: sellerId } },
    relations: ['images', 'seller'],
    order: { id: 'DESC' },
  });
  console.log('Products found:', products.length);
  return products;
}

async findWholesaleProducts(buyerId: number) {
  const buyer = await this.userRepo.findOne({
    where: { id: buyerId },
    relations: ['sellerApplication'],
  });

  if (!buyer) {
    throw new NotFoundException('Buyer not found');
  }

  const application = buyer.sellerApplication;

  if (
    buyer.role !== UserRole.SELLER ||
    !application ||
    application.status !== ApplicationStatus.APPROVED
  ) {
    throw new ForbiddenException(
      'Only approved businesses can access wholesale products.',
    );
  }

  let supplierType: BusinessType;

  if (application.businessType === BusinessType.WHOLESALER) {
    supplierType = BusinessType.BRAND;
  } else if (
    application.businessType === BusinessType.RETAILER
  ) {
    supplierType = BusinessType.WHOLESALER;
  } else {
    throw new ForbiddenException(
      'Your business type cannot purchase wholesale products.',
    );
  }

  return this.productRepo
    .createQueryBuilder('product')
    .leftJoinAndSelect('product.images', 'images')
    .innerJoin('product.seller', 'seller')
    .addSelect(['seller.id', 'seller.name'])
    .innerJoin('seller.sellerApplication', 'application')
    .addSelect([
      'application.id',
      'application.storeName',
      'application.logo',
      'application.businessType',
    ])
    .where('product.isWholesaleAvailable = :available', {
      available: true,
    })
    .andWhere('application.businessType = :supplierType', {
      supplierType,
    })
    .andWhere('application.status = :status', {
      status: ApplicationStatus.APPROVED,
    })
    .andWhere('seller.role = :role', {
      role: UserRole.SELLER,
    })
    .andWhere('seller.id != :buyerId', { buyerId })
    .orderBy('product.id', 'DESC')
    .getMany();
}


}
