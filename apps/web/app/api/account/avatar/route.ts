import { handleGetAvatar, handleRemoveAvatar, handleSetAvatar } from "@/lib/profile";
import { avatarDeps } from "@/lib/wire";

export const dynamic = "force-dynamic";

export function GET(req: Request) {
  return handleGetAvatar(req, avatarDeps());
}

export function POST(req: Request) {
  return handleSetAvatar(req, avatarDeps());
}

export function DELETE(req: Request) {
  return handleRemoveAvatar(req, avatarDeps());
}
