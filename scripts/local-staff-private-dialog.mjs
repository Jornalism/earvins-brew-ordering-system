// Credentials are serialized only into a captured private child-process pipe.
// Never print the returned value or execute this helper as a standalone command.
import {run,assert} from './local-guest-db-tools.mjs';
export async function privateDialog(){
 assert(process.platform==='win32','Windows-private-dialog-required');
 const script=String.raw`
$ErrorActionPreference='Stop'
[Console]::OutputEncoding=New-Object System.Text.UTF8Encoding($false)
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$form=New-Object Windows.Forms.Form
$form.Text="Earvin's Brew - LOCAL developer account"
$form.Size=New-Object Drawing.Size(560,380)
$form.StartPosition='CenterScreen'
$form.FormBorderStyle='FixedDialog'
$form.MaximizeBox=$false
$form.MinimizeBox=$false
$form.TopMost=$true
$form.Font=New-Object Drawing.Font('Segoe UI',10)
$hint=New-Object Windows.Forms.Label
$hint.Text='LOCAL Supabase only. Enter credentials privately. Use a unique local password (12-128 characters). Nothing is sent to chat.'
$hint.Location=New-Object Drawing.Point(20,15)
$hint.Size=New-Object Drawing.Size(505,55)
$emailLabel=New-Object Windows.Forms.Label
$emailLabel.Text='Login email'
$emailLabel.Location=New-Object Drawing.Point(20,82)
$emailLabel.Size=New-Object Drawing.Size(150,25)
$email=New-Object Windows.Forms.TextBox
$email.Location=New-Object Drawing.Point(180,80)
$email.Size=New-Object Drawing.Size(340,28)
$email.MaxLength=254
$passwordLabel=New-Object Windows.Forms.Label
$passwordLabel.Text='Local password'
$passwordLabel.Location=New-Object Drawing.Point(20,130)
$passwordLabel.Size=New-Object Drawing.Size(150,25)
$password=New-Object Windows.Forms.TextBox
$password.Location=New-Object Drawing.Point(180,128)
$password.Size=New-Object Drawing.Size(340,28)
$password.UseSystemPasswordChar=$true
$password.MaxLength=128
$confirmLabel=New-Object Windows.Forms.Label
$confirmLabel.Text='Confirm password'
$confirmLabel.Location=New-Object Drawing.Point(20,178)
$confirmLabel.Size=New-Object Drawing.Size(155,25)
$confirm=New-Object Windows.Forms.TextBox
$confirm.Location=New-Object Drawing.Point(180,176)
$confirm.Size=New-Object Drawing.Size(340,28)
$confirm.UseSystemPasswordChar=$true
$confirm.MaxLength=128
$submit=New-Object Windows.Forms.Button
$submit.Text='Create LOCAL account'
$submit.Location=New-Object Drawing.Point(180,240)
$submit.Size=New-Object Drawing.Size(210,40)
$cancel=New-Object Windows.Forms.Button
$cancel.Text='Cancel'
$cancel.Location=New-Object Drawing.Point(405,240)
$cancel.Size=New-Object Drawing.Size(115,40)
$cancel.DialogResult=[Windows.Forms.DialogResult]::Cancel
$form.AcceptButton=$submit
$form.CancelButton=$cancel
$submit.Add_Click({
 if($email.Text.Trim() -notmatch '^[^\s@]+@[^\s@]+\.[^\s@]+$' -or $password.Text.Length -lt 12 -or $password.Text -cne $confirm.Text){
  [void][Windows.Forms.MessageBox]::Show('Enter a valid email, a password of at least 12 characters, and a matching confirmation. No account has been created yet.','Check local account input')
  return
 }
 $form.Tag=@{email=$email.Text.Trim();password=$password.Text}|ConvertTo-Json -Compress
 $form.DialogResult=[Windows.Forms.DialogResult]::OK
 $form.Close()
})
$form.Controls.AddRange(@($hint,$emailLabel,$email,$passwordLabel,$password,$confirmLabel,$confirm,$submit,$cancel))
$answer=$form.ShowDialog()
if($answer -ne [Windows.Forms.DialogResult]::OK){$form.Dispose();exit 2}
$email.Clear();$password.Clear();$confirm.Clear()
[Console]::Out.WriteLine($form.Tag)
$form.Tag=$null
$form.Dispose()
`;
 const raw=await run('powershell.exe',['-NoProfile','-STA','-Command',script]);
 assert(Buffer.byteLength(raw)<=8192,'private-input-size');
 const value=JSON.parse(raw);
 assert(value&&Object.keys(value).sort().join(',')==='email,password','private-input-shape');
 assert(typeof value.email==='string'&&value.email.trim().length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.email.trim()),'email-format');
 assert(typeof value.password==='string'&&value.password.length>=12&&value.password.length<=128,'password-policy');
 return {email:value.email.trim().toLowerCase(),password:value.password};
}
