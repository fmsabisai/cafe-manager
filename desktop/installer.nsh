!macro customInstall
  ; other computers on the café's own network may reach the main computer; nothing outside it
  nsExec::Exec 'netsh advfirewall firewall delete rule name="Cafe Manager (TCP 8780)"'
  nsExec::Exec 'netsh advfirewall firewall delete rule name="Cafe Manager search (UDP 8781)"'
  nsExec::Exec 'netsh advfirewall firewall add rule name="Cafe Manager (TCP 8780)" dir=in action=allow protocol=TCP localport=8780 remoteip=localsubnet profile=any'
  nsExec::Exec 'netsh advfirewall firewall add rule name="Cafe Manager search (UDP 8781)" dir=in action=allow protocol=UDP localport=8781 remoteip=localsubnet profile=any'
!macroend
!macro customUnInstall
  nsExec::Exec 'netsh advfirewall firewall delete rule name="Cafe Manager (TCP 8780)"'
  nsExec::Exec 'netsh advfirewall firewall delete rule name="Cafe Manager search (UDP 8781)"'
!macroend
