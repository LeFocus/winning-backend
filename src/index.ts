import { Context, Hono } from 'hono'
import PocketBase from "pocketbase"
import { User } from "./components/interfaces"


const pb = new PocketBase('https://winning-db.fly.dev');

const app = new Hono()

app.get('/', (c) => {
  return c.text('Hello Worker!')
})

app.post('/createUser', async (c: Context) => {

    const user: User = await c.req.json();

    const data = {
      "password": user.password,
      "passwordConfirm": user.password,
      "email": user.email,
      "name": user.username
      }

      const record = await pb.collection('users').create(data);

      return c.json("asick");

    // Handle the error gracefully, maybe return a 400 Bad Request

}
    


)

export default app
