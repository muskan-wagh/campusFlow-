import TpoCandidateClient from "./client";

export default async function Page({ params }: { params: Promise<{ applicationId: string }> }) {
  const { applicationId } = await params;
  return <TpoCandidateClient applicationId={applicationId} />;
}
