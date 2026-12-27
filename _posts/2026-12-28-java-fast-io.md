---
title: "Java 빠른 입출력: Scanner와 println이 느린 이유와 BufferedReader, BufferedWriter 사용법"
description: "Scanner와 System.out.println이 대량 입출력에서 느린 원인을 측정과 JDK 소스로 확인하고, BufferedReader, StringTokenizer, StringBuilder, BufferedWriter의 사용법과 주의점을 정리한다."
categories: [Java]
tags: [Java, 빠른 입출력, BufferedReader, BufferedWriter, Scanner, StringTokenizer, 버퍼링]
inkling_id: 01MAXC648DA2T70PKN06G72ZX4
---

정수 100만 개를 읽어 합을 구하는 프로그램을 `Scanner`로 작성하면 입력을 읽는 데만 0.5초 가까이 걸린다. 같은 입력을 `BufferedReader`와 `StringTokenizer`로 읽으면 0.15초 안쪽으로 줄어든다. 출력도 비슷하다. 100만 줄을 `System.out.println`으로 한 줄씩 쓰면 0.5초 이상 걸리지만, `StringBuilder`에 모았다가 한 번에 출력하면 0.07초 정도면 끝난다.

입력과 출력이 수십만 줄을 넘는 알고리즘 문제에서는 이 차이만으로 시간 제한을 넘길 수 있다. 이 글은 두 방식의 속도 차이가 어디서 생기는지 JDK 소스와 시스템 콜 횟수로 확인하고, 대량 입출력에 쓰는 클래스의 사용법과 실수하기 쉬운 부분을 정리한다.

## 측정 환경

모든 예제는 OpenJDK 21.0.13, Linux, CPU 2코어 환경에서 실행했다. 시간은 JVM 시작 시간을 빼고 프로그램 안에서 `System.nanoTime()`으로 입출력 구간만 잰 값이며, 같은 측정을 세 번 반복해 대표값을 적었다. 절대 시간은 하드웨어와 JDK 버전, 입출력 대상에 따라 달라지므로 방식 사이의 상대적인 차이를 보는 용도로 읽으면 된다.

입력 데이터는 두 종류를 썼다. 첫 줄에 개수 `N = 1,000,000`이 있고, 그다음에 -10억에서 10억 사이의 정수가 이어진다. 하나는 정수 100만 개가 공백으로 구분되어 한 줄에 모두 들어 있고, 다른 하나는 한 줄에 정수가 하나씩 있다. 두 파일 모두 약 10MB다.

## 입출력이 느려지는 두 지점

Java 프로그램이 표준 입력을 읽거나 표준 출력에 쓸 때 실제 데이터 이동은 운영체제가 맡는다. Linux에서는 `read`, `write` 같은 시스템 콜이 이 일을 한다. 시스템 콜을 부를 때마다 CPU는 사용자 모드에서 커널 모드로 전환했다가 돌아오므로, 한 번에 옮기는 데이터가 몇 바이트뿐이어도 호출마다 일정한 비용이 든다.

버퍼는 이 비용을 줄이는 장치다. 데이터를 메모리의 버퍼에 모아 두었다가 큰 덩어리 단위로 한 번에 읽거나 쓰면 같은 양의 데이터를 훨씬 적은 시스템 콜로 옮길 수 있다. 입출력 속도를 결정하는 첫 번째 요인은 버퍼를 얼마나 크게, 얼마나 오래 쓰는지다.

두 번째 요인은 읽은 문자열을 해석하는 비용이다. 입력은 결국 바이트의 나열이고, `"-123"` 같은 문자열을 `int` 값으로 바꾸는 일은 프로그램이 직접 해야 한다. 이 변환을 정규식으로 하는지, 단순한 반복문으로 하는지에 따라서도 시간이 크게 달라진다.

## 입력: Scanner가 느린 이유

`Scanner`는 사용하기 편하다. `nextInt()`, `nextLong()`, `nextLine()`처럼 원하는 타입을 바로 꺼낼 수 있고 `IOException`을 처리할 필요도 없다.

```java
Scanner sc = new Scanner(System.in);
int n = sc.nextInt();
long sum = 0;
for (int i = 0; i < n; i++) {
    sum += sc.nextInt();
}
```

이 편의 기능의 대가로 `Scanner`는 두 군데에서 시간을 쓴다.

첫째, 내부 버퍼가 작다. OpenJDK 21의 `Scanner` 소스를 보면 입력을 읽어 둘 버퍼 크기가 `BUFFER_SIZE = 1024`, 즉 1024자로 정해져 있다. `BufferedReader`의 기본 버퍼는 8192자다.

둘째, 토큰마다 정규식 매칭을 한다. `nextInt()`는 다음 토큰이 정수 형식인지 정규식 패턴으로 검사한 뒤 숫자로 바꾼다. 이 패턴은 `+` 부호, 로케일에 따른 자릿수 구분 기호, 로케일별 음수 표기까지 받아들이도록 만들어져 있다. 예를 들어 미국 로케일에서는 `1,000`을 정수 1000으로 읽는다.

```java
Scanner sc = new Scanner("1,000 +7");
sc.useLocale(Locale.US);
System.out.println(sc.nextInt() + " " + sc.nextInt());
```

```txt
1000 7
```

사람이 입력하는 값을 다양한 형식으로 받아야 할 때는 이런 동작이 유용하다. 반면 공백으로 구분된 정수 100만 개를 읽는 상황에서는 토큰마다 복잡한 정규식을 돌리는 셈이 된다. 측정해 보면 `Scanner`로 정수 100만 개를 읽는 데 약 490ms가 걸렸다.

입력이 수천 개 수준이면 `Scanner`로도 충분하다. 차이가 문제가 되는 것은 입력이 수십만 개 이상으로 커질 때다.

## BufferedReader로 줄 단위로 읽기

`BufferedReader`는 문자 입력 스트림에 8192자 크기의 버퍼를 붙여 주는 클래스다. 표준 입력 `System.in`은 바이트 스트림이므로 `InputStreamReader`로 감싸 문자 스트림으로 바꾼 다음 `BufferedReader`에 넘긴다.

```java
BufferedReader br = new BufferedReader(new InputStreamReader(System.in));
String line = br.readLine();
```

`readLine()`은 줄바꿈 문자 전까지를 문자열로 돌려준다. 반환값에 줄바꿈 문자는 포함되지 않고, 더 읽을 줄이 없으면 `null`을 돌려준다. `BufferedReader`는 줄을 통째로 문자열로 줄 뿐 숫자로 바꿔 주지는 않는다. 한 줄에 값이 여러 개 있으면 직접 나누고 `Integer.parseInt()`로 변환해야 한다. 또한 `readLine()`은 `IOException`을 던질 수 있으므로 `main` 메서드에 `throws IOException`을 붙이거나 예외를 처리해야 한다.

줄을 나누는 방법은 크게 `StringTokenizer`와 `String.split()` 두 가지다.

### StringTokenizer로 나누기

`StringTokenizer`는 문자열을 구분자 기준으로 잘라 토큰을 하나씩 꺼내 준다. 구분자를 지정하지 않으면 공백, 탭, 줄바꿈 문자를 구분자로 쓴다.

```java
BufferedReader br = new BufferedReader(new InputStreamReader(System.in));
int n = Integer.parseInt(br.readLine().trim());
StringTokenizer st = new StringTokenizer("");
long sum = 0;
for (int i = 0; i < n; i++) {
    while (!st.hasMoreTokens()) {
        st = new StringTokenizer(br.readLine());
    }
    sum += Integer.parseInt(st.nextToken());
}
```

`while (!st.hasMoreTokens())` 부분은 현재 줄의 토큰을 다 쓰면 다음 줄을 읽어 오는 역할을 한다. 이렇게 쓰면 정수가 한 줄에 모여 있든 여러 줄에 흩어져 있든 같은 코드로 읽을 수 있다.

이 방식은 두 입력 파일 모두에서 약 135\~150ms가 걸렸다. `Scanner`보다 3배 이상 빠르다. `StringTokenizer`는 정규식을 쓰지 않고, 각 문자가 구분자인지만 비교하면서 문자열을 앞에서부터 훑기 때문이다.

`StringTokenizer`의 Javadoc은 이 클래스를 호환성 때문에 남겨 둔 레거시 클래스로 소개하고, 새 코드에는 `String.split()`이나 `java.util.regex` 사용을 권한다. 그래도 단순한 공백 구분 입력을 빠르게 나누는 용도로는 지금도 널리 쓰인다.

### String.split()으로 나누기

`split()`은 줄을 한 번에 배열로 나눈다.

```java
String[] parts = br.readLine().split(" ");
for (String s : parts) {
    sum += Integer.parseInt(s);
}
```

`split()`의 인자는 정규식이다. 다만 OpenJDK의 `String.split()`은 인자가 정규식 메타 문자가 아닌 한 글자(`" "`, `","` 등)이면 정규식 엔진을 거치지 않는 빠른 경로로 처리한다. 그래서 `split(" ")`은 한 줄에 정수가 하나씩 있는 입력에서 약 130ms로 `StringTokenizer`와 비슷했다.

정수 100만 개가 한 줄에 모두 있는 입력에서는 약 210\~250ms로 느려졌다. `split()`은 줄 전체를 나눠 원소 100만 개짜리 문자열 배열을 한 번에 만들기 때문에 메모리를 많이 쓰고 가비지 컬렉션 부담도 커진다. `StringTokenizer`는 토큰을 꺼낼 때마다 문자열을 하나씩 만든다.

`split(" ")`은 공백이 두 칸 이상 연속되거나 줄 앞에 공백이 있으면 빈 문자열을 원소로 만든다. `"1  2".split(" ")`의 결과는 `["1", "", "2"]`이고, 빈 문자열을 `Integer.parseInt()`에 넘기면 `NumberFormatException`이 발생한다. 입력의 공백 형식을 믿기 어렵다면 `trim().split("\\s+")`을 쓴다. 이 경우 인자가 한 글자가 아니므로 정규식 엔진을 사용하고, 그만큼 느려진다.

### StreamTokenizer

`StreamTokenizer`는 입력 스트림을 읽으면서 바로 토큰과 숫자를 구분해 준다. 측정에서는 약 185\~190ms로 `Scanner`보다는 빠르고 `StringTokenizer`보다는 조금 느렸다.

```java
StreamTokenizer st = new StreamTokenizer(new BufferedReader(new InputStreamReader(System.in)));
st.nextToken();
int n = (int) st.nval;
```

이 클래스를 범용 입력 처리에 쓸 때는 주의할 점이 있다. 숫자 토큰의 값은 `double` 타입 필드 `nval`에 저장된다. `double`은 2\^53을 넘는 정수를 정확히 표현하지 못하므로 큰 `long` 값을 읽으면 값이 바뀐다. 또한 기본 설정에서 `/`를 주석 시작 문자로 취급해 그 뒤의 같은 줄 내용을 버린다. 토큰 종류와 값을 출력하는 프로그램에 다음 입력을 넣어 보면 두 문제가 모두 드러난다.

```txt
9007199254740993 a/b 3.5 hello
```

```txt
number: 9007199254740992
word: a
```

첫 번째 수는 1이 작아졌고, `a` 다음의 `/` 이후 내용인 `b 3.5 hello`는 아예 읽히지 않았다. 입력이 `int` 범위의 정수뿐이라는 확신이 있을 때만 쓰는 편이 안전하다.

### 바이트를 직접 읽어 숫자로 바꾸기

더 빠른 속도가 필요하면 문자열을 만들지 않고 바이트를 직접 읽어 숫자로 바꿀 수 있다. 큰 바이트 배열에 입력을 한 번에 읽어 두고, 숫자 문자를 만날 때마다 `result * 10 + (c - '0')`으로 누적한다.

```java
static class FastReader {
    private final InputStream in;
    private final byte[] buffer = new byte[1 << 16];
    private int len = 0, ptr = 0;

    FastReader(InputStream in) { this.in = in; }

    private int read() throws IOException {
        if (ptr == len) {
            len = in.read(buffer, 0, buffer.length);
            ptr = 0;
            if (len <= 0) { len = 0; return -1; }
        }
        return buffer[ptr++];
    }

    int nextInt() throws IOException {
        int c = read();
        while (c != -1 && c <= ' ') c = read();   // 공백과 줄바꿈 건너뛰기
        if (c == -1) throw new EOFException();
        boolean negative = c == '-';
        if (negative) c = read();
        int result = 0;
        while (c >= '0' && c <= '9') {
            result = result * 10 + (c - '0');
            c = read();
        }
        return negative ? -result : result;
    }
}
```

`new FastReader(System.in)`으로 만들어 `nextInt()`를 호출하면 된다. 이 방식은 약 30ms로 `StringTokenizer`보다도 4\~5배 빨랐다. 토큰마다 `String` 객체를 만들지 않고, 바이트를 문자로 바꾸는 디코딩 과정도 거치지 않기 때문이다.

대신 이 코드는 공백으로 구분된 ASCII 정수만 처리한다. 숫자가 아닌 문자가 섞여 있어도 오류를 내지 않고, `int` 범위를 넘는 값이 들어오면 경고 없이 오버플로가 일어난다. `nextLong()`이나 문자열 읽기가 필요하면 같은 방식으로 메서드를 더 만들어야 한다. 대부분의 문제는 `BufferedReader`와 `StringTokenizer`로 충분하므로, 이 방식은 입력이 매우 크고 시간 제한이 빡빡할 때 꺼내 쓰는 선택지로 보면 된다. 흔히 보는 비슷한 코드는 `System.in`을 `DataInputStream`으로 감싸는데, 바이트 배열 단위로 읽기만 한다면 `InputStream`을 그대로 써도 동작과 속도에 차이가 없다.

### 입력 방식별 측정 결과

정수 100만 개를 읽어 합을 구하는 데 걸린 시간이다.

| 방식 | 한 줄에 100만 개 | 한 줄에 1개씩 |
| --- | --- | --- |
| `Scanner.nextInt()` | 약 485ms | 약 495ms |
| `BufferedReader`와 `StringTokenizer` | 약 135ms | 약 150ms |
| `BufferedReader`와 `split(" ")` | 약 210\~250ms | 약 130ms |
| `StreamTokenizer` | 약 185ms | 약 190ms |
| 바이트 직접 파싱 | 약 30ms | 약 30ms |

## 출력: System.out.println이 느린 이유

출력 쪽은 `System.out`이 어떻게 만들어지는지 보면 원인이 드러난다. OpenJDK 21의 `System` 클래스는 표준 출력을 다음과 같이 만든다([System.java](https://github.com/openjdk/jdk21u/blob/master/src/java.base/share/classes/java/lang/System.java)).

```java
return new PrintStream(new BufferedOutputStream(out, 128), true, ...);
```

버퍼가 있긴 하지만 크기가 128바이트에 불과하다. 두 번째 인자 `true`는 자동 flush(autoFlush)를 켠다는 뜻이다. flush는 버퍼에 모인 데이터를 실제 출력 대상으로 내보내는 동작이다. 자동 flush가 켜진 `PrintStream`은 `println()`을 호출할 때마다, 그리고 출력하는 문자열에 줄바꿈 문자가 들어 있을 때마다 버퍼를 비운다. 그래서 `println()`을 100만 번 부르면 `write` 시스템 콜도 100만 번 가까이 일어난다.

`strace`로 `write` 시스템 콜 횟수를 세어 보면 이 차이가 숫자로 보인다. 0부터 999,999까지 한 줄에 하나씩 출력했을 때 `System.out.println`은 `write`를 1,000,019번 호출했다. 같은 내용을 `BufferedWriter`로 출력하면 약 860번이었다. 두 경우 모두 JVM이 스스로 수행하는 몇 번의 호출이 포함되어 있다.

![println은 128바이트 버퍼를 줄마다 비워 write를 약 100만 번 호출하고, BufferedWriter는 8192자 버퍼를 모아서 비워 약 860번 호출한다.](</assets/inkling/e7f1c56765ae1aa57841cd43f6c90e46.png>)

`PrintStream`의 출력 메서드는 여러 스레드가 동시에 호출해도 출력이 섞이지 않도록 호출마다 락을 잡는다. 줄마다 flush하는 비용에 이 동기화 비용까지 호출 횟수만큼 쌓인다.

출력 대상에 따라서도 차이가 커진다. 파일로 리디렉션했을 때 `println` 100만 번은 약 550ms였지만, 파이프(`| cat > /dev/null`)로 넘겼을 때는 약 1,200ms로 두 배 넘게 느려졌다. 버퍼를 쓰는 방식은 두 경우 모두 100ms 안팎으로 거의 같았다. 시스템 콜 한 번의 비용이 클수록 호출 횟수를 줄이는 효과도 커진다.

### StringBuilder에 모아서 한 번에 출력하기

가장 간단한 방법은 출력할 내용을 `StringBuilder`에 모두 모은 뒤 마지막에 한 번만 출력하는 것이다.

```java
StringBuilder sb = new StringBuilder();
for (int i = 0; i < n; i++) {
    sb.append(i).append('\n');
}
System.out.print(sb);
```

`append()`는 `int`, `long`, `char`, `String` 등을 모두 받으므로 숫자를 문자열로 바꾸는 코드를 따로 쓸 필요가 없다. 측정 결과는 약 65ms였다.

이 방법은 출력 전체를 메모리에 들고 있어야 한다. 100만 줄 정도는 문제가 없지만, 출력이 수백 MB에 이르면 메모리 제한에 걸릴 수 있다.

### BufferedWriter

`BufferedWriter`는 출력 스트림에 문자 버퍼를 붙여 주는 클래스다. `BufferedReader`와 마찬가지로 바이트 스트림인 `System.out`을 `OutputStreamWriter`로 감싸서 넘긴다.

```java
BufferedWriter bw = new BufferedWriter(new OutputStreamWriter(System.out));
for (int i = 0; i < n; i++) {
    bw.write(String.valueOf(i));
    bw.newLine();
}
bw.flush();
```

일반 스레드(플랫폼 스레드)에서 만든 `BufferedWriter`는 8192자 크기의 버퍼를 쓴다. 버퍼가 가득 차면 그 내용을 내보내고, 마지막에 남은 내용은 `flush()`를 호출해야 출력된다. 측정 결과는 약 85\~90ms였다. `StringBuilder`보다 조금 느리지만, 버퍼가 찰 때마다 내보내므로 출력량이 늘어도 버퍼가 차지하는 메모리는 일정하다.

`BufferedWriter`를 쓸 때 실수하기 쉬운 부분이 있다.

`flush()`를 빠뜨리면 버퍼에 남은 내용이 출력되지 않는다. 출력이 8192자보다 적으면 아무것도 나오지 않는다. 다음 코드는 실행해도 빈 출력으로 끝난다.

```java
BufferedWriter bw = new BufferedWriter(new OutputStreamWriter(System.out));
bw.write("hello");
bw.newLine();
// bw.flush()를 호출하지 않음
```

`write(int c)`는 숫자를 출력하는 메서드가 아니다. 인자로 받은 정수를 문자 코드로 보고 해당 문자 하나를 쓴다. `bw.write(65)`는 `65`가 아니라 `A`를 출력한다. 숫자를 출력하려면 `String.valueOf()`로 문자열로 바꿔서 넘긴다.

```java
bw.write(65);                    // A
bw.write(String.valueOf(65));    // 65
```

`newLine()`은 시스템 속성 `line.separator`에 정해진 줄 구분자를 쓴다. Linux와 macOS에서는 `\n`이지만 Windows에서는 `\r\n`이다. 출력 형식을 정확히 `\n`으로 맞춰야 한다면 `bw.write('\n')`을 쓴다.

### PrintWriter

`println()`과 `printf()`를 그대로 쓰고 싶다면 `PrintWriter`로 `BufferedWriter`를 감싼다.

```java
PrintWriter pw = new PrintWriter(new BufferedWriter(new OutputStreamWriter(System.out)));
for (int i = 0; i < n; i++) {
    pw.println(i);
}
pw.flush();
```

생성자에 자동 flush 여부를 넘기지 않으면 `PrintWriter`는 자동 flush를 끈 상태로 만들어진다. 그래서 `System.out.println`과 사용법은 같아도 줄마다 시스템 콜이 일어나지 않는다. 측정 결과는 약 110ms였다. `PrintWriter`도 마지막에 `flush()`를 호출해야 하고, `println()` 역시 `line.separator`를 줄 구분자로 쓴다.

`PrintWriter`의 출력 메서드는 `IOException`을 던지지 않는다. 오류가 나도 내부에 기록만 해 두므로 확인하려면 `checkError()`를 호출해야 한다. 알고리즘 문제에서는 거의 문제가 되지 않지만, 파일 저장처럼 출력 실패를 알아야 하는 코드에서는 이 동작을 고려해야 한다.

### 출력 방식별 측정 결과

0부터 999,999까지 한 줄에 하나씩 출력하는 데 걸린 시간이다. 네 방식의 출력 파일 내용은 모두 같았다.

| 방식 | 파일로 리디렉션 | 파이프로 전달 |
| --- | --- | --- |
| `System.out.println` | 약 550ms | 약 1,200ms |
| `StringBuilder`에 모아 한 번 출력 | 약 65ms | 약 67ms |
| `BufferedWriter` | 약 87ms | 약 91ms |
| `BufferedWriter`를 감싼 `PrintWriter` | 약 110ms | 약 120ms |

## 자주 하는 실수

### Scanner와 BufferedReader를 함께 쓰기

같은 `System.in`에 `Scanner`와 `BufferedReader`를 섞어 쓰면 입력이 사라질 수 있다. 두 클래스 모두 필요한 것보다 많은 입력을 미리 읽어 자기 버퍼에 담아 두기 때문이다. 다음 코드에 `1`, `2`, `3`을 한 줄씩 입력하면 `BufferedReader`는 두 번째 줄을 읽지 못한다.

```java
Scanner sc = new Scanner(System.in);
int first = sc.nextInt();
BufferedReader br = new BufferedReader(new InputStreamReader(System.in));
System.out.println(first + " / " + br.readLine());
```

```txt
1 / null
```

`Scanner`는 입력을 1024자 단위로 미리 읽어 간다. 이 예제처럼 입력이 짧으면 `nextInt()`를 처리하는 동안 입력 전체가 `Scanner`의 버퍼로 들어가고, `BufferedReader`가 읽을 데이터는 남지 않는다. 입력 클래스는 프로그램 전체에서 하나만 만들어 쓴다.

### flush 대신 close 호출하기

`bw.close()`도 버퍼를 비우지만, 감싸고 있는 `System.out`까지 닫는다. 그 뒤에 `System.out.println`을 호출하면 아무것도 출력되지 않는다. 출력을 다른 곳에서 더 해야 한다면 `close()` 대신 `flush()`를 호출한다.

### 대화형 문제에서 flush를 미루기

프로그램이 질문을 출력하고 채점기가 그 답을 다시 입력으로 주는 대화형 문제에서는 출력을 모아 두면 안 된다. 질문이 버퍼에 남아 있으면 채점기는 입력을 기다리고 프로그램은 응답을 기다리면서 둘 다 멈춘다. 질문을 출력할 때마다 `flush()`를 호출해야 한다.

## 정리

대량 입출력에서 시간을 잡아먹는 것은 시스템 콜 횟수와 문자열 해석이다. `Scanner`는 작은 버퍼와 토큰마다 수행하는 정규식 매칭 때문에, `System.out.println`은 128바이트 버퍼와 줄마다 일어나는 자동 flush 때문에 데이터가 많아질수록 느려진다.

알고리즘 문제에서는 다음 조합으로 대부분의 입출력 시간 문제를 해결할 수 있다.

```java
import java.io.*;
import java.util.*;

public class Main {
    public static void main(String[] args) throws IOException {
        BufferedReader br = new BufferedReader(new InputStreamReader(System.in));
        StringTokenizer st = new StringTokenizer(br.readLine());
        int n = Integer.parseInt(st.nextToken());

        StringBuilder sb = new StringBuilder();
        st = new StringTokenizer(br.readLine());
        for (int i = 0; i < n; i++) {
            int x = Integer.parseInt(st.nextToken());
            sb.append(x * 2).append('\n');
        }
        System.out.print(sb);
    }
}
```

이 코드는 첫 줄에서 `n`을 읽고 둘째 줄의 정수 `n`개를 각각 두 배로 바꿔 한 줄씩 출력한다. 입력 `3`과 `1 -2 5`를 넣으면 `2`, `-4`, `10`이 한 줄씩 출력된다. 입력은 `BufferedReader`와 `StringTokenizer`로 읽고, 출력은 `StringBuilder`에 모아 한 번에 내보낸다. 출력이 너무 커서 메모리가 걱정되면 `StringBuilder` 대신 `BufferedWriter`를 쓰고 마지막에 `flush()`를 호출한다. 입력이 수백만 개 이상이고 시간 제한이 빡빡하면 바이트를 직접 파싱하는 방식을 고려한다.

## 참고 자료

- [Scanner (Java SE 21 API)](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Scanner.html)
- [BufferedReader (Java SE 21 API)](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/io/BufferedReader.html)
- [StringTokenizer (Java SE 21 API)](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/StringTokenizer.html)
- [StreamTokenizer (Java SE 21 API)](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/io/StreamTokenizer.html)
- [PrintStream (Java SE 21 API)](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/io/PrintStream.html)
- [BufferedWriter (Java SE 21 API)](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/io/BufferedWriter.html)
- [PrintWriter (Java SE 21 API)](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/io/PrintWriter.html)
- [OpenJDK 21 소스: System.java](https://github.com/openjdk/jdk21u/blob/master/src/java.base/share/classes/java/lang/System.java)
- [OpenJDK 21 소스: Scanner.java](https://github.com/openjdk/jdk21u/blob/master/src/java.base/share/classes/java/util/Scanner.java)
- [OpenJDK 21 소스: String.java](https://github.com/openjdk/jdk21u/blob/master/src/java.base/share/classes/java/lang/String.java)
