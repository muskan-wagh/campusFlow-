import TpoDriveDetailClient from "./client";

export default async function Page({ params }: { params: Promise<{ driveId: string }> }) {
  const { driveId } = await params;
  return <TpoDriveDetailClient driveId={driveId} />;
}
