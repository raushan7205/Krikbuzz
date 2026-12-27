import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
const prisma = new PrismaClient();
export const TEAM_A = 'Mumbai Mavericks';
export const TEAM_B = 'Bengaluru Blasters';
export const SEED_PLAYERS = [
    // Mumbai Mavericks
    { name: 'Rohan Sharma', team: TEAM_A, role: 'batsman', battingOrder: 1, isBowler: false },
    { name: 'Ishan Varma', team: TEAM_A, role: 'keeper', battingOrder: 2, isBowler: false },
    { name: 'Surya Kulkarni', team: TEAM_A, role: 'batsman', battingOrder: 3, isBowler: false },
    { name: 'Tilak Nair', team: TEAM_A, role: 'batsman', battingOrder: 4, isBowler: false },
    { name: 'Hardik Deshmukh', team: TEAM_A, role: 'allrounder', battingOrder: 5, isBowler: true },
    { name: 'Naman Patel', team: TEAM_A, role: 'allrounder', battingOrder: 6, isBowler: true },
    { name: 'Krunal Joshi', team: TEAM_A, role: 'allrounder', battingOrder: 7, isBowler: true },
    { name: 'Deepak Chawla', team: TEAM_A, role: 'bowler', battingOrder: 8, isBowler: true },
    { name: 'Jasprit Rao', team: TEAM_A, role: 'bowler', battingOrder: 9, isBowler: true },
    { name: 'Trent Mercer', team: TEAM_A, role: 'bowler', battingOrder: 10, isBowler: true },
    { name: 'Akash Shetty', team: TEAM_A, role: 'bowler', battingOrder: 11, isBowler: true },
    // Bengaluru Blasters
    { name: 'Virat Kapoor', team: TEAM_B, role: 'batsman', battingOrder: 1, isBowler: false },
    { name: 'Phil Carter', team: TEAM_B, role: 'keeper', battingOrder: 2, isBowler: false },
    { name: 'Rajat Menon', team: TEAM_B, role: 'batsman', battingOrder: 3, isBowler: false },
    { name: 'Liam Brooks', team: TEAM_B, role: 'allrounder', battingOrder: 4, isBowler: true },
    { name: 'Jitesh Iyer', team: TEAM_B, role: 'batsman', battingOrder: 5, isBowler: false },
    { name: 'Krunal Bose', team: TEAM_B, role: 'allrounder', battingOrder: 6, isBowler: true },
    { name: 'Tim Vance', team: TEAM_B, role: 'allrounder', battingOrder: 7, isBowler: true },
    { name: 'Bhuvneshwar Gill', team: TEAM_B, role: 'bowler', battingOrder: 8, isBowler: true },
    { name: 'Mohammed Khan', team: TEAM_B, role: 'bowler', battingOrder: 9, isBowler: true },
    { name: 'Josh Hazlewood Jr', team: TEAM_B, role: 'bowler', battingOrder: 10, isBowler: true },
    { name: 'Yash Thakur', team: TEAM_B, role: 'bowler', battingOrder: 11, isBowler: true },
];
export async function seedDatabase(client = prisma) {
    const adminName = process.env.ADMIN_NAME ?? 'Match Admin';
    const adminEmail = process.env.ADMIN_EMAIL ?? 'admin@krikbuzz.live';
    const adminPassword = process.env.ADMIN_PASSWORD ?? 'AdminPassword123!';
    const passwordHash = await bcrypt.hash(adminPassword, 10);
    await client.user.upsert({
        where: { email: adminEmail },
        update: {
            name: adminName,
            role: 'admin',
        },
        create: {
            name: adminName,
            email: adminEmail,
            passwordHash,
            role: 'admin',
        },
    });
    await client.match.upsert({
        where: { id: 'demo' },
        update: {},
        create: {
            id: 'demo',
            name: 'Mumbai Mavericks vs Bengaluru Blasters — T20 Live Clash',
            status: 'live',
            teamA: TEAM_A,
            teamB: TEAM_B,
            battingTeam: TEAM_A,
            bowlingTeam: TEAM_B,
            cycle: 1,
            currentInnings: 1,
            currentOver: 0,
            currentBall: 0,
            totalRuns: 0,
            totalWickets: 0,
            legalBalls: 0,
            lastSeq: 0,
        },
    });
    for (const player of SEED_PLAYERS) {
        await client.player.upsert({
            where: {
                team_name: {
                    team: player.team,
                    name: player.name,
                },
            },
            update: {
                role: player.role,
                battingOrder: player.battingOrder,
                isBowler: player.isBowler,
            },
            create: player,
        });
    }
}
const isDirect = process.argv[1]?.endsWith('seed.ts') || process.argv[1]?.endsWith('seed.js');
if (isDirect) {
    seedDatabase()
        .then(async () => {
        console.log('Seed completed: admin user, demo match, and 22 players ready.');
        await prisma.$disconnect();
    })
        .catch(async (err) => {
        console.error('Seed failed:', err);
        await prisma.$disconnect();
        process.exit(1);
    });
}
//# sourceMappingURL=seed.js.map