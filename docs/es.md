# Culligan

Supervise y controle sus descalcificadores de agua Culligan desde Gladys: nivel de sal, agua blanda restante antes de la próxima regeneración, consumo de agua, modo vacaciones y bypass.

La integración lee los descalcificadores de su cuenta **Culligan Connect** (Smart HE, Smart Modernity…) a través de la nube de Culligan, como la aplicación móvil. El descalcificador no tiene API local: Gladys necesita conexión a Internet y el descalcificador debe estar conectado al Wi-Fi.

## Instalación

1. Configure primero el descalcificador en la aplicación móvil **Culligan Connect** y compruebe que muestra allí sus valores.
2. En Gladys, abra **Integraciones** y luego la tienda de integraciones externas.
3. Busque **Culligan**, haga clic en **Instalar** y espere a que arranque el contenedor.

## Configuración

Abra la pestaña **Configuración** de la integración:

- **Correo electrónico** y **Contraseña**: los de su cuenta Culligan Connect. Se quedan en Gladys y solo se envían a Culligan.
- **Unidades del descalcificador**: los descalcificadores Culligan Connect envían galones US, que la integración convierte a litros. Elija «Litros» solo si los volúmenes mostrados en Gladys son 3,8 veces demasiado altos.
- **Alerta de sal baja (%)**: umbral del disparador de escena «Nivel de sal bajo» (20 % por defecto).
- **Intervalo de actualización (s)**: frecuencia de lectura de los descalcificadores (5 minutos por defecto, un minuto como mínimo).

Guarde y haga clic en **Probar la conexión**: la integración lista los descalcificadores encontrados. Añádalos desde la pestaña **Descubrimiento**.

## Dispositivos

Cada descalcificador se convierte en un dispositivo de Gladys con:

| Función                                                                   | Unidad  |
| ------------------------------------------------------------------------- | ------- |
| Agua blanda restante (antes de la próxima regeneración)                   | L       |
| Agua usada hoy, consumo medio diario, total descalcificado                | L       |
| Caudal actual                                                             | m³/h    |
| Nivel de sal                                                              | %       |
| Días de sal restantes, días desde la última regeneración                  | días    |
| Regeneración esta noche                                                   | sí / no |
| **Modo vacaciones** (controlable)                                         | sí / no |
| **Bypass** (controlable: activado = bypass permanente, desactivado = fin) | sí / no |
| Código de error, última y próxima regeneración                            | texto   |

La insignia del dispositivo indica si el descalcificador está conectado a la nube de Culligan («cloud») o no («unreachable»).

## Escenas y paneles

**Disparadores de escena** (cada uno puede filtrarse por descalcificador):

- **Nivel de sal bajo**: el nivel de sal bajó del umbral de alerta. Variables: nivel de sal, días de sal restantes.
- **Regeneración realizada**: el descalcificador registró una nueva regeneración. Variables: fecha, total de regeneraciones.
- **Modo cambiado**: el descalcificador cambió entre descalcificación, vacaciones y bypass desde la app de Culligan o el propio aparato (un cambio hecho desde Gladys no lo activa). Filtro por el nuevo modo; variables: modo nuevo y anterior.
- **Error del descalcificador**: el descalcificador indica un nuevo código de error. Variable: el código.
- **Descalcificador en línea / sin conexión**: el descalcificador perdió o recuperó su conexión con la nube de Culligan.

Los disparadores se activan cuando un valor cambia entre dos actualizaciones, nunca al arrancar.

**Acciones de escena**:

- **Modo vacaciones del descalcificador**: activarlo o desactivarlo.
- **Activar el bypass del descalcificador**: permanente (duración 0) o de 1 a 90 minutos — práctico para regar el jardín con agua sin tratar.
- **Detener el bypass del descalcificador**.
- **Actualizar un descalcificador**: lo lee ahora y pasa a las siguientes acciones de la escena el nivel de sal, los días de sal restantes, el agua blanda restante, el agua usada hoy, el modo y la conexión.

**Widget de panel «Descalcificador Culligan»**: indicador de sal, agua blanda restante y consumo del día (en directo), el modo, la conexión, la próxima y la última regeneración y el código de error, con botones para activar o detener el modo vacaciones y el bypass (con confirmación) y para actualizar. Elija el descalcificador en los ajustes del widget, o déjelo vacío para mostrar el primero.

## Ayuda

¿Una pregunta o un problema? Pregunte en el [foro de la comunidad Gladys](https://community.gladysassistant.com) o abra una issue en el [repositorio de GitHub](https://github.com/prohand/gladys-culligan/issues).

Esta integración no está afiliada a Culligan. Utiliza el mismo servicio en la nube que la aplicación Culligan Connect, que Culligan puede modificar sin previo aviso.
