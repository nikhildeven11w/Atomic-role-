const {
  Client, GatewayIntentBits, Partials, PermissionsBitField,
  Events
} = require("discord.js");

const token = process.env.DISCORD_TOKEN;
const guildId = process.env.GUILD_ID;
const roleId = process.env.ATOMIC_ROLE_ID;
const logChannelId = process.env.MOD_LOG_CHANNEL_ID;

if (!token || !guildId || !roleId) {
  console.error("Missing DISCORD_TOKEN, GUILD_ID, or ATOMIC_ROLE_ID environment variable.");
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.MessageContent
  ],
  partials: [Partials.Channel]
});

const recentMessages = new Map();

async function log(guild, message) {
  if (!logChannelId) return;
  const channel = guild.channels.cache.get(logChannelId);
  if (channel && channel.isTextBased()) {
    channel.send({ content: message }).catch(() => {});
  }
}

client.once(Events.ClientReady, c => {
  console.log(`Logged in as ${c.user.tag}`);
});

client.on(Events.GuildMemberAdd, async member => {
  if (member.guild.id !== guildId) return;
  try {
    await member.roles.add(roleId, "Automatic Atomic role assignment");
    await log(member.guild, `✅ Assigned **Atomic** role to ${member.user.tag}`);
  } catch (err) {
    console.error("Role assignment failed:", err.message);
    await log(member.guild, `⚠️ Could not assign Atomic role to ${member.user.tag}. Check Manage Roles and role hierarchy.`);
  }
});

client.on(Events.MessageCreate, async message => {
  if (!message.guild || message.author.bot || message.guild.id !== guildId) return;
  const content = message.content || "";
  const member = message.member;
  if (!member) return;

  // Basic anti-spam: 6 messages within 7 seconds.
  const now = Date.now();
  const times = recentMessages.get(message.author.id) || [];
  const fresh = times.filter(t => now - t < 7000);
  fresh.push(now);
  recentMessages.set(message.author.id, fresh);

  let reason = "";
  if (fresh.length >= 6) reason = "Spam (6 messages in 7 seconds)";
  if (!reason && /discord\.gg\/|discord\.com\/invite\//i.test(content)) {
    reason = "Discord invite link";
  }
  if (!reason && (message.mentions.users.size + message.mentions.roles.size) >= 6) {
    reason = "Excessive mentions";
  }

  if (!reason) return;
  try {
    await message.delete();
    if (member.moderatable) {
      await member.timeout(10 * 60 * 1000, reason);
    }
    await log(message.guild, `🛡️ Action: **${reason}** | User: ${message.author.tag}`);
  } catch (err) {
    console.error("Moderation action failed:", err.message);
  }
});

client.login(token);
