import { IsBoolean, IsEnum, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { ProductCategory } from 'src/common/enums/product-category.enum';

export class CreateProductDto {
  @IsNotEmpty()
  @IsString()
  name!: string;

  @IsNotEmpty()
  @IsString()
  description!: string;

  @IsEnum(ProductCategory)
category!: ProductCategory;

  @IsNumber()
  price!: number;

  @IsOptional()
  @IsNumber()
  stock?: number;

  @IsOptional()
@IsBoolean()
isWholesaleAvailable?: boolean;

@IsOptional()
@IsNumber()
@Min(0.01)
wholesalePrice?: number;

@IsOptional()
@IsInt()
@Min(1)
minimumOrderQuantity?: number;

}
