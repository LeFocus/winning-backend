import { Context, Hono } from 'hono'
import PocketBase from "pocketbase"
import { logIn, userCreation } from "../components/interfaces"



export const authApp = new Hono()

const pb = new PocketBase('https://pocketbase-production-dc71.up.railway.app/');


authApp.get('/', (c) => {
  return c.text("Welcome to auth side")
})


// middleware



// User registration route
authApp.post('/userRegistration', async (c: Context) => {

    const user: userCreation = await c.req.json();

    const data = {
      "password": user.password,
      "passwordConfirm": user.password,
      "email": user.email,
      "name": user.username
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

  try {
    const authData = await pb.collection('users').authWithPassword(log.email, log.password)
    return c.json({message: "User successfully logged in", token: authData.token})
  }catch (e:any){
    return c.json({error: e.message}, 400);
    }
  }

)

export default authApp