# DocSync setup on Windows

Install DocSync from the [latest Windows release](../../../releases/latest). The installer requires a separate local ONLYOFFICE Docs service. Set it up once and DocSync can start or reuse it when you open the app.

## Set up the editor

1. Install [WSL 2 with Ubuntu](https://learn.microsoft.com/windows/wsl/setup/environment) and keep the default NAT networking mode.
2. [Install Docker Engine in Ubuntu](https://docs.docker.com/engine/install/ubuntu/) and start its daemon.
3. Run these commands in Ubuntu to create the local document server. Keep the port bound to `127.0.0.1`.

```bash
export JWT_SECRET="$(openssl rand -hex 32)"
sudo --preserve-env=JWT_SECRET docker run -d --name docsync-onlyoffice \
  --publish 127.0.0.1:8080:80 \
  --env JWT_SECRET --env ALLOW_PRIVATE_IP_ADDRESS=true \
  onlyoffice/documentserver@sha256:ca17889f10b11141cc6441836aebdd2835cf3e1b49681b2fd6e155c94b7850b3
unset JWT_SECRET
```

## Open DocSync

Launch DocSync from the Windows Start menu. Add two related DOCX files to start a document set. Open a file in the editor and select **Save** after editing. Choose **Matching files** to update unambiguous matches in the other files or **This file only** to limit the edit to the current document.

If the editor can't connect, check that the container is running and Windows loopback port 8080 is available. From PowerShell, `Invoke-RestMethod http://127.0.0.1:8080/healthcheck` should return `true` when the service is ready. Then select **Try again** in DocSync.
