import { IsBoolean, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class CreateProductDto {
  @IsNotEmpty()
  @IsString()
  name!: string;

  @IsNotEmpty()
  @IsString()
  description!: string;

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
