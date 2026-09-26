/** Where `/` should send the visitor. Auth-off preview uses the dashboard dev user. */
export function rootDestination(input: { authConfigured: boolean; signedIn: boolean }): "/app" | "/login" {
  return !input.authConfigured || input.signedIn ? "/app" : "/login";
}
