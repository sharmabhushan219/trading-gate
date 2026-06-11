import dotenv from 'dotenv';
dotenv.config();

const { connectDatabase } = await import('../build/backend/lib/database.js');
const { default: sequelize } = await import('../build/backend/lib/database.js');
const { buildPortfolioAnalytics } = await import('../build/backend/services/portfolio/portfolio-intelligence.service.js');
const { default: User } = await import('../build/backend/models/user.model.js');

await connectDatabase();

const user = await User.findOne();
if (!user) {
  console.log('No users in database — skipping analytics verification.');
  await sequelize.close();
  process.exit(0);
}

const analytics = await buildPortfolioAnalytics(user.id);
console.log('buildPortfolioAnalytics OK:', {
  tradeCount: analytics.summary?.tradeCount,
  holdingsCount: analytics.metrics?.holdingsCount,
});

await sequelize.close();
