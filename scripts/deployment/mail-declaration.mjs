// Native owner-account inputs and platform-assigned relay inputs have different
// names. Both declarations share resource identity and the same deployment kit.
export const managedDeployPath='management/integration/managed-deploy.json';
export const nativeSetupPath='management/integration/native-setup.json';
export function managedMailDeclaration(declaration){
 const managed=structuredClone(declaration);
 for(const secret of managed.secrets??[])if(secret.binding==='MAIL_API_KEY')secret.environment=secret.binding;
 return managed;
}
/** The setup manifest without the managed-mail keys, which only the platform issues (MAIL_API_KEY and
 * RER_MAIL_INGRESS_KEY: a Business's mail.mailbox or mail.sender answer, or a platform installation's own).
 * No manifest generates them (a generated key authenticates nowhere); native deploys plan from this one,
 * where their MAIL_API_KEY maps the owner's EMAIL_API_KEY. */
export function issuedMailSetupManifest(manifest){
 const issued=structuredClone(manifest);
 issued.fields=issued.fields.filter(field=>!(field.input==='managed'&&field.when?.field==='MAIL_MODE'&&field.when.equals==='rer'));
 return issued;
}
