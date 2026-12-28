import { createFileRoute } from "@tanstack/react-router";
import { LayarMemuat } from "@/components/common/LayarMemuat";
import { LoginPage } from "@/components/auth/LoginPage";

export const Route = createFileRoute("/login")({ ssr: false, pendingComponent: LayarMemuat, component: LoginPage });