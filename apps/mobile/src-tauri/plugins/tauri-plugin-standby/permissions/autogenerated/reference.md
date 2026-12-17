## Default Permission

Allows the AgentBell app to start, stop and query the Android background
standby foreground service, and to keep its foreground window awake. The
service only keeps the already-authorized local agent session connection alive.

#### This default permission set includes the following:

- `allow-start`
- `allow-stop`
- `allow-status`
- `allow-set-keep-awake`

## Permission Table

<table>
<tr>
<th>Identifier</th>
<th>Description</th>
</tr>


<tr>
<td>

`standby:allow-set-keep-awake`

</td>
<td>

Enables the set_keep_awake command without any pre-configured scope.

</td>
</tr>

<tr>
<td>

`standby:deny-set-keep-awake`

</td>
<td>

Denies the set_keep_awake command without any pre-configured scope.

</td>
</tr>

<tr>
<td>

`standby:allow-start`

</td>
<td>

Enables the start command without any pre-configured scope.

</td>
</tr>

<tr>
<td>

`standby:deny-start`

</td>
<td>

Denies the start command without any pre-configured scope.

</td>
</tr>

<tr>
<td>

`standby:allow-status`

</td>
<td>

Enables the status command without any pre-configured scope.

</td>
</tr>

<tr>
<td>

`standby:deny-status`

</td>
<td>

Denies the status command without any pre-configured scope.

</td>
</tr>

<tr>
<td>

`standby:allow-stop`

</td>
<td>

Enables the stop command without any pre-configured scope.

</td>
</tr>

<tr>
<td>

`standby:deny-stop`

</td>
<td>

Denies the stop command without any pre-configured scope.

</td>
</tr>
</table>
