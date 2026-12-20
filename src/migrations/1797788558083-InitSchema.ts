import { MigrationInterface, QueryRunner } from "typeorm";

export class InitSchema1797788558083 implements MigrationInterface {
    name = 'InitSchema1797788558083'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "seller_application" ADD "logo" text`);
        await queryRunner.query(`ALTER TABLE "seller_application" ADD "coverImage" text`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "seller_application" DROP COLUMN "coverImage"`);
        await queryRunner.query(`ALTER TABLE "seller_application" DROP COLUMN "logo"`);
    }

}
