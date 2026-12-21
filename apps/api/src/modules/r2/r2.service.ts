import {
  DeleteObjectCommand,
  DeleteObjectCommandOutput,
  GetObjectCommand,
  GetObjectCommandOutput,
  ListObjectsV2Command,
  ListObjectsV2CommandOutput,
  PutObjectCommand,
  PutObjectCommandOutput,
  S3Client,
} from '@aws-sdk/client-s3';
import { Injectable } from '@nestjs/common';

@Injectable()
export class R2Service {
  private readonly bucket = process.env.R2_BUCKET_NAME;

  private readonly client = new S3Client({
    region: 'auto',
    endpoint: process.env.R2_ENDPOINT,
    credentials: {
      accessKeyId: process.env.ACCESS_KEY_ID ?? '',
      secretAccessKey: process.env.ACCESS_KEY ?? '',
    },
  });

  /**
   * Initializes the module dependencies.
   * @returns The initialized class instance
   */
  constructor() {
    if (!this.bucket || !process.env.R2_ENDPOINT) {
      throw new Error('R2_BUCKET_NAME or R2_ENDPOINT must be configured.');
    }
  }

  /**
   * Uploads an object to the configured R2 bucket.
   * @param key - The destination object key
   * @param body - The object contents
   * @param contentType - The optional media type of the object
   * @param bucket - Optional private bucket override
   * @returns The R2 upload response
   */
  async upload(
    key: string,
    body: Buffer,
    contentType?: string,
    bucket?: string,
  ): Promise<PutObjectCommandOutput> {
    return await this.client.send(
      new PutObjectCommand({
        Bucket: bucket ?? this.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
      }),
    );
  }

  /**
   * Downloads an object from the configured R2 bucket.
   * @param key - The object key to retrieve
   * @param bucket - Optional private bucket override
   * @returns The R2 download response
   */
  async download(
    key: string,
    bucket?: string,
  ): Promise<GetObjectCommandOutput> {
    return await this.client.send(
      new GetObjectCommand({
        Bucket: bucket ?? this.bucket,
        Key: key,
      }),
    );
  }

  /**
   * Lists objects from the configured R2 bucket.
   * @param prefix - The optional object-key prefix to filter by
   * @param continuationToken - The optional token for the next result page
   * @param bucket - Optional private bucket override
   * @returns A page of matching R2 objects
   */
  async list(
    prefix?: string,
    continuationToken?: string,
    bucket?: string,
  ): Promise<ListObjectsV2CommandOutput> {
    return await this.client.send(
      new ListObjectsV2Command({
        Bucket: bucket ?? this.bucket,
        Prefix: prefix,
        ContinuationToken: continuationToken,
      }),
    );
  }

  /**
   * Deletes an object from the configured R2 bucket.
   * @param key - The object key to delete
   * @param bucket - Optional private bucket override
   * @returns The R2 deletion response
   */
  async delete(
    key: string,
    bucket?: string,
  ): Promise<DeleteObjectCommandOutput> {
    return await this.client.send(
      new DeleteObjectCommand({
        Bucket: bucket ?? this.bucket,
        Key: key,
      }),
    );
  }
}
