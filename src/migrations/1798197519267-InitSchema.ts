import { MigrationInterface, QueryRunner } from "typeorm";

export class InitSchema1798197519267 implements MigrationInterface {
    name = 'InitSchema1798197519267'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "product" ALTER COLUMN "minimumOrderQuantity" SET DEFAULT '10'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "product" ALTER COLUMN "minimumOrderQuantity" SET DEFAULT '1'`);
    }

}
