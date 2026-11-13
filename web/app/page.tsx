import { Suspense } from "react";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Brand } from "@/app/components/brand";

function Landing() {
  return (
    <div>
      <header className="top-nav is-solid">
        <Brand />
        <div className="nav-actions">
          <Link className="btn btn-secondary" href="/sign-in">
            Sign in
          </Link>
          <Link className="btn btn-primary" href="/sign-up">
            Get started
          </Link>
        </div>
      </header>
      <main className="wrap hero">
        <p className="eyebrow">For Cisco NetAcad classes</p>
        <h1 className="display-md">See who is actually studying.</h1>
        <p className="subhead">
          Active time, course match, and an integrity bar for skips and speed-up —
          only on the assigned NetAcad course.
        </p>
        <div className="hero-actions">
          <Link className="btn btn-primary" href="/sign-up">
            Create a professor account
          </Link>
          <Link className="btn btn-secondary" href="/sign-in">
            Sign in
          </Link>
        </div>
        <p className="hero-note">
          Professor website. Students install the Chrome extension from a class roster — zip,
          then Load unpacked.
        </p>
      </main>
    </div>
  );
}

async function HomeAuth() {
  const { userId } = await auth();
  if (userId) {
    redirect("/classes");
  }
  return <Landing />;
}

export default function Home() {
  return (
    <Suspense>
      <HomeAuth />
    </Suspense>
  );
}
