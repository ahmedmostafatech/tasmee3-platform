# Tasmee3 (تسميع)
Teacher dashboard + student typing practice with instant correction (Arabic and English).
Stack: static HTML/JS (no build) + Supabase (Auth, Postgres, RLS) + Vercel.

## 1) Supabase  (project name: tasmee3)
1. Create a project, then SQL Editor -> paste and run `supabase/schema.sql`.
2. Authentication -> Sign In / Providers: turn ON **Allow anonymous sign-ins** (students use it).
3. Same page: Email provider is on. While testing you may turn OFF "Confirm email".
4. Project Settings -> API: copy the Project URL and the **anon public** key into `config.js`.
   Never put the `service_role` key in this project.

## 2) Run locally
`npx serve .`  then open `/teacher` and `/`.

## 3) GitHub + Vercel  (repo name: tasmee3-platform)
Push this folder to GitHub, import the repo in Vercel (Framework: Other, no build command, output = root).
Then in Supabase -> Authentication -> URL Configuration set Site URL to your Vercel URL.

## Use
Teacher: `/teacher` -> sign up -> new class (get the class code) -> new lesson -> add words
(`Father | أب | 👨` per line) -> tick "visible to students".
Students: open the site root, enter the class code and a nickname.
Lesson modes: guided (wrong letters are rejected) or exam (checked at the end, 2 tries).
