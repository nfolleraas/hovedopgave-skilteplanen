import type { AuthTransaction } from '../../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';

type TransactionScope =
  | { provider: 'SIGNICAT' }
  | { provider: 'KEYCLOAK'; loginType: 'MUNICIPALITY' };

/**
 * Atomically claims and reads a single unexpired login transaction.
 * @param prisma - The provider repository's database client.
 * @param stateHash - The digest of the complete callback state.
 * @param consumedAt - The instant used for both expiry and consumption.
 * @param scope - The provider and any required login type.
 * @returns The claimed transaction or null if the callback cannot claim it.
 */
export function claimTransaction(
  prisma: PrismaService,
  stateHash: string,
  consumedAt: Date,
  scope: TransactionScope,
): Promise<AuthTransaction | null> {
  return prisma.$transaction(
    /**
     * Reads the transaction only when this callback won the conditional update.
     * @param transaction - The active Prisma transaction client.
     * @returns The claimed record or null if the update did not claim one row.
     */
    async (transaction) => {
      const result = await transaction.authTransaction.updateMany({
        where: {
          ...scope,
          stateHash,
          consumedAt: null,
          expiresAt: { gt: consumedAt },
        },
        data: { consumedAt },
      });
      if (result.count !== 1) return null;
      return transaction.authTransaction.findUniqueOrThrow({
        where: { stateHash },
      });
    },
  );
}
