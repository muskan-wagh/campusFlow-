import RecruiterCandidateClient from "./client";

export default async function Page({ params }: { params: Promise<{ applicationId: string }> }) {
  const { applicationId } = await params;
  return <RecruiterCandidateClient applicationId={applicationId} />;
}
