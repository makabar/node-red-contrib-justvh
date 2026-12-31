# Security and safe operation

Use a trusted, isolated LAN. Restrict HTTP access to the intended peers. Protect both editor and HTTP nodes. The TV transport uses HTTP. Bearer tokens, Basic authentication and stream paths can be observed on the network. A LAN-only address check is insufficient on an untrusted network.

Store tokens and camera paths only in credential fields. Secure Node-RED's credential secret, flows, logs and backups. Never use a complete-message Debug node on HTTP callbacks. Rotate compromised credentials. Never publish live flows, QR codes, hostnames or camera paths.

Gate has Test only enabled by default. Multi-client Action has no such switch. Only connect trusted input flows to Popup and Update. Do not store camera credentials in editable URL fields or actionContext. Use a protected upstream source for dynamic values.

The Gate demo contains synthetic sensor inputs. Keep it disconnected from real actuators. Safety interlocks, authorisation of persons, physical protection and sensor verification are the installation operator's responsibility. A TV, an inferred gate state and an HTTP status code cannot provide these safeguards.

Report sensitive issues privately to the maintainer using GitHub private vulnerability reporting if available. Include only sanitised details.
