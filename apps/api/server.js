import "@repo/env";  // MUST be first, before all other imports
import express from "express";
import { prisma } from "@repo/db"
const app = express();
app.use(express.json());
app.get("/", (req, res) => {
    res.status(200).json({
        success: true,
        message: "http server of mono repo working fine"
    })
})
app.get("/health",(req,res)=>{
    res.status(200).json({
        status : "ok"
    })
})
app.post("/add", async (req, res) => {
    try {
        const {name,email,posts} = req.body;
        const user = await prisma.user.create({
            data: {
                name: name,
                email: email,
                posts: posts ? { create: posts } : undefined
            },
            include: {
                posts: true,
            },
        });
        res.status(201).json({
            success : true,
            message : "user created",
            user : user
        })
    }catch(error){
        res.status(500).json({
            success : false,
            message : error.message 
        })
    }
})
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
    console.log("listning to ", PORT);
})