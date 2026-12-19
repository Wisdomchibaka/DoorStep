// The new workflow stays disabled until the database and rollout are reviewed.
export const marketplaceEnabled = () => process.env.DOORSTEP_MARKETPLACE_ENABLED === 'true'
export const marketplaceTestPayments = () => process.env.DOORSTEP_MARKETPLACE_TEST_PAYMENTS === 'true'
