import { Context, Hono } from 'hono'
import PocketBase from "pocketbase"
import { logIn, userCreation } from "../components/interfaces"

export const authApp = new Hono()


authApp.get('/', (c) => {
  return c.text("Welcome to auth side")
})

// User registration route
authApp.post('/userRegistration', async (c: Context) => {

    const user: userCreation = await c.req.json();
    const pb = new PocketBase('https://pocketbase-production-dc71.up.railway.app/');

    const data = {
      "password": user.password,
      "passwordConfirm": user.password,
      "email": user.email,
      "name": user.username,
      }

      try {
        const record = await pb.collection('users').create(data);
        return c.json({Message: "User succesfully created"});
      } catch (e: any)
      {
        return c.json({error: e.message})
      }

})


// log in route
authApp.post('/login', async (c)  => {
  const log: logIn = await c.req.json();
  const pb = new PocketBase('https://pocketbase-production-dc71.up.railway.app/');

  try {
    const authData = await pb.collection('users').authWithPassword(log.email, log.password)
    return c.json({
      message: "User successfully logged in",
      token: authData.token,
      userID: authData.record.id,
      email: authData.record.email,
    })
  }catch (e:any){
    return c.json({error: e.message}, 400);
    }
  }

)

// Update focus session and manage streak
authApp.post('/updateFocusSession', async (c: Context) => {
  try {
    const { userId, focusMinutes, date } = await c.req.json();
    const pb = new PocketBase('https://pocketbase-production-dc71.up.railway.app/');

    if (focusMinutes < 30) {
      return c.json({error: "Focus session must be at least 30 minutes"}, 400);
    }

    // Normalize date to YYYY-MM-DD
    const sessionDate = new Date(date).toISOString().split('T')[0];

    // Check if user already has a focus session today
    const existingSession = await pb.collection('focusSessions').getFirstListItem(
      `userId = "${userId}" && date = "${sessionDate}"`
    ).catch(() => null);

    if (existingSession) {
      return c.json({message: "Already recorded a focus session today"}, 200);
    }

    // Get user's last streak info
    const userRecord = await pb.collection('users').getOne(userId);
    let currentStreak = userRecord.streak || 0;
    let lastStreakDate = userRecord.lastStreakDate || null;

    // Calculate if streak should continue or reset
    if (lastStreakDate) {
      const lastDate = new Date(lastStreakDate);
      const today = new Date(sessionDate);
      const daysDiff = Math.floor((today.getTime() - lastDate.getTime()) / (1000 * 60 * 60 * 24));

      if (daysDiff === 1) {
        // Consecutive day, increment streak
        currentStreak += 1;
      } else if (daysDiff > 1) {
        // Streak broken, restart
        currentStreak = 1;
      }
      // else daysDiff === 0, same day, don't increment
    } else {
      // First focus session
      currentStreak = 1;
    }

    // Create focus session record
    await pb.collection('focusSessions').create({
      userId,
      focusMinutes,
      date: sessionDate,
    });

    // Update user streak
    await pb.collection('users').update(userId, {
      streak: currentStreak,
      lastStreakDate: sessionDate,
    });

    return c.json({
      message: "Focus session recorded",
      streak: currentStreak,
      date: sessionDate,
    });
  } catch (e: any) {
    return c.json({error: e.message}, 500);
  }
})

// Get user streak and focus history
authApp.get('/getStreak/:userId', async (c: Context) => {
  try {
    const userId = c.req.param('userId');
    const pb = new PocketBase('https://pocketbase-production-dc71.up.railway.app/');

    // Get user streak info
    const userRecord = await pb.collection('users').getOne(userId);
    const currentStreak = userRecord.streak || 0;

    // Get last 28 days of focus sessions
    const focusSessions = await pb.collection('focusSessions').getFullList({
      filter: `userId = "${userId}"`,
      sort: '-date',
    });

    // Create a map of dates with focus sessions
    const focusMap = new Map();
    focusSessions.forEach((session: any) => {
      focusMap.set(session.date, session.focusMinutes);
    });

    // Generate last 28 days
    const streakData = [];
    for (let i = 27; i >= 0; i--) {
      const date = new Date();
      date.setDate(date.getDate() - i);
      const dateStr = date.toISOString().split('T')[0];
      const focusMinutes = focusMap.get(dateStr) || 0;
      streakData.push({
        date: dateStr,
        hasFocus: focusMinutes >= 30,
        focusMinutes,
      });
    }

    return c.json({
      currentStreak,
      streakData,
      lastStreakDate: userRecord.lastStreakDate || null,
    });
  } catch (e: any) {
    return c.json({error: e.message}, 500);
  }
})

export default authApp