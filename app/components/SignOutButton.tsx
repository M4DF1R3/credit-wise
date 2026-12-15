export function SignOutButton() {
  return (
    <form action="/auth/signout" method="post">
      <button className="link-button" type="submit">Sign out</button>
    </form>
  );
}
